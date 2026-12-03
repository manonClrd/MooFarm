import express from "express";
import prisma from "../prismaClient.js";
import { requireFarmMember, noWriteForVisitors, toInt, allCowsInFarm } from "../middleware/farmAccess.js";

const router = express.Router();

// Toutes les routes : utilisateur connecté, compte actif, rattaché à une ferme.
// Un vêlage appartient à la ferme de sa vache (calving.cow.farm_id) : on ne touche qu'à ceux de MA ferme.
router.use(requireFarmMember, noWriteForVisitors);

const COWS_ERROR = "cow_id, bull_id and calf_id must be cows of your farm";

// Charge un vêlage de MA ferme (null s'il n'existe pas ou appartient à une autre ferme)
const findMyCalving = (calving_id, farm_id) =>
  prisma.calving.findFirst({ where: { calving_id, cow: { farm_id } } });

// Ce qu'on renvoie avec chaque vêlage : la mère (avec sa ferme), le taureau et le veau
const include = {
  cow: {
    select: {
      cow_id: true,
      tag: true,
      farm: { select: { farm_id: true, name: true } },
    },
  },
  bull: { select: { cow_id: true, tag: true } },
  calf: { select: { cow_id: true, tag: true, sex: true, birth_date: true } },
};

// Convertit une valeur en Date. undefined reste undefined, null reste null.
const toDate = (value) => {
  if (value === undefined || value === null) return value;
  return new Date(value);
};

const isInvalidDate = (d) => d instanceof Date && isNaN(d.getTime());

// start_date = début de la gestation, end_date = date du vêlage, calculée par le serveur
const GESTATION_DAYS = 275;
const addDays = (date, days) => new Date(date.getTime() + days * 24 * 60 * 60 * 1000);

// Gestion commune des erreurs Prisma
const handleError = (err, res, action) => {
  console.error(err);
  if (err.code === "P2025") {
    return res.status(404).json({ error: "Calving not found" });
  }
  // P2003 = clé étrangère invalide (cow_id, bull_id ou calf_id inexistant)
  if (err.code === "P2003") {
    return res.status(400).json({ error: "cow_id, bull_id or calf_id does not exist" });
  }
  res.status(500).json({ error: `Failed to ${action} calving` });
};

// GET /calving - liste des vêlages
// Filtres : ?cow_id=5  ?bull_id=3  ?state=...  ?farm_id=2  ?farm_name=Germeaux
router.get("/", async (req, res) => {
  try {
    const { cow_id, bull_id, state, farm_id } = req.query;

    // ?farm_id=... est toléré s'il vaut ma ferme, sinon refusé
    if (farm_id && Number(farm_id) !== req.user.farm_id) {
      return res.status(403).json({ error: "You can only access your own farm" });
    }

    // Le filtre de ferme est toujours appliqué, les autres filtres s'y ajoutent
    const where = { cow: { farm_id: req.user.farm_id } };
    if (cow_id) where.cow_id = Number(cow_id);
    if (bull_id) where.bull_id = Number(bull_id);
    if (state) where.state = state;

    const calvings = await prisma.calving.findMany({
      where,
      include,
      orderBy: { start_date: "desc" },
    });
    res.json(calvings);
  } catch (err) {
    handleError(err, res, "fetch");
  }
});

// GET /calving/:id - un vêlage précis
router.get("/:id", async (req, res) => {
  try {
    const id = toInt(req.params.id);
    if (id === null) return res.status(400).json({ error: "Invalid calving id" });
    const calving = await prisma.calving.findFirst({
      where: { calving_id: id, cow: { farm_id: req.user.farm_id } },
      include,
    });
    if (!calving) return res.status(404).json({ error: "Calving not found" });
    res.json(calving);
  } catch (err) {
    handleError(err, res, "fetch");
  }
});

// POST /calving - créer un vêlage
router.post("/", async (req, res) => {
  try {
    const { cow_id, bull_id, calf_id, start_date, state } = req.body; // end_date est ignoré : calculé ci-dessous

    if (!cow_id || !start_date || !state) {
      return res.status(400).json({ error: "Missing required fields: cow_id, start_date, state" });
    }

    const start = toDate(start_date);
    if (isInvalidDate(start)) {
      return res.status(400).json({ error: "Invalid date format" });
    }
    const end = addDays(start, GESTATION_DAYS);

    // la vache, le taureau et le veau doivent être dans MA ferme
    if (!(await allCowsInFarm([toInt(cow_id), toInt(bull_id), toInt(calf_id)], req.user.farm_id)) || toInt(cow_id) === null) {
      return res.status(400).json({ error: COWS_ERROR });
    }

    const calving = await prisma.calving.create({
      data: {
        cow_id: toInt(cow_id),
        bull_id: toInt(bull_id),
        calf_id: toInt(calf_id),
        start_date: start,
        end_date: end,
        state,
      },
      include,
    });
    res.status(201).json(calving);
  } catch (err) {
    handleError(err, res, "create");
  }
});

// POST /calving/bulk - créer plusieurs vêlages d'un coup (tout ou rien)
router.post("/bulk", async (req, res) => {
  try {
    const items = req.body;

    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: "Expected a non-empty array of calvings" });
    }

    // Validation de chaque élément avant d'écrire quoi que ce soit
    const data = [];
    for (let i = 0; i < items.length; i++) {
      const { cow_id, bull_id, calf_id, start_date, end_date, state } = items[i];

      if (!cow_id || !start_date || !state) {
        return res
          .status(400)
          .json({ error: `Item ${i}: missing required fields (cow_id, start_date, state)` });
      }

      const start = toDate(start_date);
      const end = toDate(end_date);
      if (isInvalidDate(start) || isInvalidDate(end)) {
        return res.status(400).json({ error: `Item ${i}: invalid date format` });
      }

      data.push({
        cow_id: toInt(cow_id),
        bull_id: toInt(bull_id),
        calf_id: toInt(calf_id),
        start_date: start,
        end_date: end,
        state,
      });
    }

    // toutes les vaches citées doivent être dans MA ferme
    const allIds = data.flatMap((d) => [d.cow_id, d.bull_id, d.calf_id]);
    if (data.some((d) => d.cow_id === null) || !(await allCowsInFarm(allIds, req.user.farm_id))) {
      return res.status(400).json({ error: COWS_ERROR });
    }

    // Transaction : si un seul vêlage échoue, aucun n'est créé
    const created = await prisma.$transaction(
      data.map((d) => prisma.calving.create({ data: d }))
    );

    res.status(201).json({ count: created.length });
  } catch (err) {
    handleError(err, res, "create");
  }
});

// PUT /calving/:id - remplacement COMPLET
// Champs obligatoires : cow_id, start_date, state
// Champs optionnels absents (bull_id, calf_id) => remis à null. end_date est calculé (start_date + 275 jours).
router.put("/:id", async (req, res) => {
  try {
    const { cow_id, bull_id, calf_id, start_date, state } = req.body; // end_date est ignoré : calculé ci-dessous

    if (!cow_id || !start_date || !state) {
      return res
        .status(400)
        .json({ error: "PUT requires cow_id, start_date and state (use PATCH for partial updates)" });
    }

    const start = toDate(start_date);
    if (isInvalidDate(start)) {
      return res.status(400).json({ error: "Invalid date format" });
    }
    const end = addDays(start, GESTATION_DAYS);

    const id = toInt(req.params.id);
    if (id === null) return res.status(400).json({ error: "Invalid calving id" });
    if (!(await findMyCalving(id, req.user.farm_id))) {
      return res.status(404).json({ error: "Calving not found" });
    }
    if (!(await allCowsInFarm([toInt(cow_id), toInt(bull_id), toInt(calf_id)], req.user.farm_id)) || toInt(cow_id) === null) {
      return res.status(400).json({ error: COWS_ERROR });
    }

    const calving = await prisma.calving.update({
      where: { calving_id: id },
      data: {
        cow_id: toInt(cow_id),
        start_date: start,
        state,
        bull_id: toInt(bull_id),
        calf_id: toInt(calf_id),
        end_date: end,
      },
      include,
    });
    res.json(calving);
  } catch (err) {
    handleError(err, res, "update");
  }
});

// PATCH /calving/:id - modification PARTIELLE
// Seuls les champs envoyés changent. Un champ absent garde sa valeur.
// Envoyer explicitement null efface bull_id ou calf_id. end_date est calculé (start_date + 275 jours).
router.patch("/:id", async (req, res) => {
  try {
    const { cow_id, bull_id, calf_id, start_date, state } = req.body; // end_date est ignoré : recalculé si start_date change

    // Les champs obligatoires ne peuvent pas être mis à null
    if (cow_id === null || start_date === null || state === null) {
      return res.status(400).json({ error: "cow_id, start_date and state cannot be null" });
    }

    const start = toDate(start_date);
    if (isInvalidDate(start)) {
      return res.status(400).json({ error: "Invalid date format" });
    }
    // la date de vêlage suit la date de début de gestation
    const end = start ? addDays(start, GESTATION_DAYS) : undefined;

    const id = toInt(req.params.id);
    if (id === null) return res.status(400).json({ error: "Invalid calving id" });
    if (!(await findMyCalving(id, req.user.farm_id))) {
      return res.status(404).json({ error: "Calving not found" });
    }
    // undefined = inchangé, null = effacé (bull_id / calf_id seulement)
    const opt = (v) => (v === undefined ? undefined : toInt(v));
    const ids = [cow_id, bull_id, calf_id].map(opt);
    if (cow_id !== undefined && ids[0] === null) {
      return res.status(400).json({ error: "cow_id must be an integer" });
    }
    if (!(await allCowsInFarm(ids.map((v) => v ?? null), req.user.farm_id))) {
      return res.status(400).json({ error: COWS_ERROR });
    }

    const calving = await prisma.calving.update({
      where: { calving_id: id },
      data: {
        cow_id: ids[0],
        bull_id: ids[1],
        calf_id: ids[2],
        start_date: start,
        end_date: end,
        state,
      },
      include,
    });
    res.json(calving);
  } catch (err) {
    handleError(err, res, "update");
  }
});

// DELETE /calving/:id - supprimer un vêlage
router.delete("/:id", async (req, res) => {
  try {
    const id = toInt(req.params.id);
    if (id === null) return res.status(400).json({ error: "Invalid calving id" });
    // Seuls les vêlages de MA ferme peuvent être supprimés
    if (!(await findMyCalving(id, req.user.farm_id))) {
      return res.status(404).json({ error: "Calving not found" });
    }
    await prisma.calving.delete({ where: { calving_id: id } });
    res.status(204).send();
  } catch (err) {
    handleError(err, res, "delete");
  }
});

export default router;