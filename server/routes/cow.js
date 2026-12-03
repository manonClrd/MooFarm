import express from "express";
import prisma from "../prismaClient.js";
import { requireFarmMember, noWriteForVisitors, toInt, allCowsInFarm } from "../middleware/farmAccess.js";

const router = express.Router();

// Toutes les routes : utilisateur connecté, compte actif, rattaché à une ferme.
// Ensuite, chaque route ne touche QUE aux vaches de req.user.farm_id.
router.use(requireFarmMember, noWriteForVisitors);

// Les champs mother_id / father_id doivent désigner des vaches de la même ferme
const PARENTS_ERROR = "mother_id and father_id must be cows of your farm";

const cowInclude = {
  farm: { select: { farm_id: true, name: true, location: true } },
  mother: { select: { cow_id: true, tag: true } },
  father: { select: { cow_id: true, tag: true } },
};

const COW_STATUSES = ["on_farm", "sold"];

const toDate = (value) => {
  if (value === undefined || value === null) return value;
  return new Date(value);
};

const isInvalidDate = (d) => d instanceof Date && isNaN(d.getTime());

const handleError = (err, res, action) => {
  console.error(err);
  if (err.code === "P2025") {
    return res.status(404).json({ error: "Cow not found" });
  }
  if (err.code === "P2002") {
    return res.status(409).json({ error: "Tag already exists" });
  }
  // P2003 = clé étrangère invalide (farm_id, mother_id ou father_id inexistant)
  if (err.code === "P2003") {
    return res.status(400).json({ error: "farm_id, mother_id or father_id does not exist" });
  }
  res.status(500).json({ error: `Failed to ${action} cow` });
};


// GET /cow/:id - une vache précise
router.get("/:id", async (req, res) => {
  try {
    const id = toInt(req.params.id);
    if (id === null) {
      return res.status(400).json({ error: "Invalid cow id" });
    }
    // Une vache d'une autre ferme est traitée comme si elle n'existait pas
    const cow = await prisma.cow.findFirst({ where: { cow_id: id, farm_id: req.user.farm_id } });
    if (!cow) return res.status(404).json({ error: "Cow not found" });
    res.json(cow);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to fetch cow" });
  }
});

// GET /cow - liste toutes les vaches, avec leur ferme
// Filtres : /cow?farm_id=1  ou  /cow?farm_name=Germeau
router.get("/", async (req, res) => {
  try {
    // On ne liste que les vaches de MA ferme. ?farm_id=... est toléré s'il vaut ma ferme.
    const { farm_id } = req.query;
    if (farm_id && Number(farm_id) !== req.user.farm_id) {
      return res.status(403).json({ error: "You can only access your own farm" });
    }
    const where = { farm_id: req.user.farm_id };

    const cows = await prisma.cow.findMany({
      where,
      include: {
        farm: { select: { farm_id: true, name: true, location: true } },
      },
    });
    res.json(cows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to fetch cows" });
  }
});
// POST /cow - ajouter une vache (toujours dans MA ferme)
router.post("/", async (req, res) => {
  try {
    const { farm_id, tag, birth_date, sex, mother_id, father_id, status = "on_farm" } = req.body;

    if (!tag || !birth_date || !sex) {
      return res.status(400).json({ error: "Missing required fields: tag, birth_date, sex" });
    }
    // farm_id est facultatif (le serveur le connaît) mais s'il est envoyé, il doit être le mien
    if (farm_id !== undefined && farm_id !== null && Number(farm_id) !== req.user.farm_id) {
      return res.status(403).json({ error: "You can only add cows to your own farm" });
    }
    if (!["F", "M"].includes(sex)) {
      return res.status(400).json({ error: 'sex must be "F" or "M"' });
    }
    if (!COW_STATUSES.includes(status)) {
      return res.status(400).json({ error: "status must be on_farm or sold" });
    }
    const birth = toDate(birth_date);
    if (isInvalidDate(birth)) {
      return res.status(400).json({ error: "Invalid date format" });
    }
    if (!(await allCowsInFarm([toInt(mother_id), toInt(father_id)], req.user.farm_id))) {
      return res.status(400).json({ error: PARENTS_ERROR });
    }

    const cow = await prisma.cow.create({
      data: {
        farm_id: req.user.farm_id,
        tag,
        birth_date: birth,
        sex,
        mother_id: toInt(mother_id),
        father_id: toInt(father_id),
        status,
      },
    });
    res.status(201).json(cow);
  } catch (err) {
    handleError(err, res, "create");
  }
});

// POST /cow/bulk - ajouter plusieurs vaches d'un coup (toutes dans MA ferme)
router.post("/bulk", async (req, res) => {
  try {
    const cows = req.body; // tableau d'objets vache

    if (!Array.isArray(cows) || cows.length === 0) {
      return res.status(400).json({ error: "Expected a non-empty array of cows" });
    }

    const data = [];
    for (let i = 0; i < cows.length; i++) {
      const c = cows[i] ?? {};
      if (!c.tag || !c.birth_date || !c.sex) {
        return res.status(400).json({ error: `Item ${i}: missing required fields (tag, birth_date, sex)` });
      }
      if (c.farm_id !== undefined && c.farm_id !== null && Number(c.farm_id) !== req.user.farm_id) {
        return res.status(403).json({ error: `Item ${i}: you can only add cows to your own farm` });
      }
      if (!["F", "M"].includes(c.sex)) {
        return res.status(400).json({ error: `Item ${i}: sex must be "F" or "M"` });
      }
      const birth = toDate(c.birth_date);
      if (isInvalidDate(birth)) {
        return res.status(400).json({ error: `Item ${i}: invalid date format` });
      }
      data.push({
        farm_id: req.user.farm_id,
        tag: c.tag,
        birth_date: birth,
        sex: c.sex,
        mother_id: toInt(c.mother_id),
        father_id: toInt(c.father_id),
        status: COW_STATUSES.includes(c.status) ? c.status : "on_farm",
      });
    }

    const parents = data.flatMap((d) => [d.mother_id, d.father_id]);
    if (!(await allCowsInFarm(parents, req.user.farm_id))) {
      return res.status(400).json({ error: PARENTS_ERROR });
    }

    const created = await prisma.cow.createMany({ data });
    res.status(201).json({ count: created.count });
  } catch (err) {
    handleError(err, res, "create");
  }
});

// PUT /cow/:id - remplacement COMPLET
// Obligatoires : tag, birth_date, sex, farm_id
// mother_id et father_id absents => remis à null
router.put("/:id", async (req, res) => {
  try {
    const { tag, birth_date, sex, mother_id, father_id, farm_id, status = 'on_farm' } = req.body;

    if (!tag || !birth_date || !sex || !farm_id) {
      return res
        .status(400)
        .json({ error: "PUT requires tag, birth_date, sex and farm_id (use PATCH for partial updates)" });
    }
    if (!["F", "M"].includes(sex)) {
      return res.status(400).json({ error: 'sex must be "F" or "M"' });
    }
    if (!COW_STATUSES.includes(status)) {
      return res.status(400).json({ error: "status must be on_farm or sold" });
    }

    const birth = toDate(birth_date);
    if (isInvalidDate(birth)) {
      return res.status(400).json({ error: "Invalid date format" });
    }

    // La vache doit être dans MA ferme, et ne peut pas être déplacée vers une autre
    const id = toInt(req.params.id);
    if (id === null) return res.status(400).json({ error: "Invalid cow id" });
    const existing = await prisma.cow.findFirst({ where: { cow_id: id, farm_id: req.user.farm_id } });
    if (!existing) return res.status(404).json({ error: "Cow not found" });
    if (Number(farm_id) !== req.user.farm_id) {
      return res.status(403).json({ error: "You cannot move a cow to another farm" });
    }
    if (!(await allCowsInFarm([toInt(mother_id), toInt(father_id)], req.user.farm_id))) {
      return res.status(400).json({ error: PARENTS_ERROR });
    }

    const cow = await prisma.cow.update({
      where: { cow_id: id },
      data: {
        tag,
        birth_date: birth,
        sex,
        farm_id: req.user.farm_id,
        mother_id: toInt(mother_id),
        father_id: toInt(father_id),
        status,
      },
      include: cowInclude,
    });
    res.json(cow);
  } catch (err) {
    handleError(err, res, "update");
  }
});

// PATCH /cow/:id - modification PARTIELLE
// Un champ absent garde sa valeur. null efface mother_id / father_id.
router.patch("/:id", async (req, res) => {
  try {
    const { tag, birth_date, sex, mother_id, father_id, farm_id, status } = req.body; // pas de valeur par défaut : status absent = inchangé

    if (tag === null || birth_date === null || sex === null || farm_id === null) {
      return res.status(400).json({ error: "tag, birth_date, sex and farm_id cannot be null" });
    }
    if (sex !== undefined && !["F", "M"].includes(sex)) {
      return res.status(400).json({ error: 'sex must be "F" or "M"' });
    }
    if (status !== undefined && !COW_STATUSES.includes(status)) {
      return res.status(400).json({ error: "status must be on_farm or sold" });
    }

    const birth = toDate(birth_date);
    if (isInvalidDate(birth)) {
      return res.status(400).json({ error: "Invalid date format" });
    }

    const id = toInt(req.params.id);
    if (id === null) return res.status(400).json({ error: "Invalid cow id" });
    const existing = await prisma.cow.findFirst({ where: { cow_id: id, farm_id: req.user.farm_id } });
    if (!existing) return res.status(404).json({ error: "Cow not found" });
    if (farm_id !== undefined && Number(farm_id) !== req.user.farm_id) {
      return res.status(403).json({ error: "You cannot move a cow to another farm" });
    }
    // undefined = inchangé, null = effacé
    const parent = (v) => (v === undefined ? undefined : toInt(v));
    if (!(await allCowsInFarm([parent(mother_id), parent(father_id)].map((v) => v ?? null), req.user.farm_id))) {
      return res.status(400).json({ error: PARENTS_ERROR });
    }

    const cow = await prisma.cow.update({
      where: { cow_id: id },
      data: {
        tag,
        birth_date: birth,
        sex,
        mother_id: parent(mother_id),
        father_id: parent(father_id),
        status, // undefined = inchangé
      },
      include: cowInclude,
    });
    res.json(cow);
  } catch (err) {
    handleError(err, res, "update");
  }
});


// DELETE /cow/:id - supprimer une vache
router.delete("/:id", async (req, res) => {
  try {
    const id = toInt(req.params.id);
    if (id === null) return res.status(400).json({ error: "Invalid cow id" });
    // Seules les vaches de MA ferme peuvent être supprimées
    const existing = await prisma.cow.findFirst({ where: { cow_id: id, farm_id: req.user.farm_id } });
    if (!existing) return res.status(404).json({ error: "Cow not found" });

    await prisma.cow.delete({ where: { cow_id: id } });
    res.status(204).send();
  } catch (err) {
    console.error(err);
    if (err.code === "P2025") {
      return res.status(404).json({ error: "Cow not found" });
    }
    // P2003 = la vache est encore référencée (vêlages, ou mère/père d'une autre vache)
    if (err.code === "P2003") {
      return res.status(409).json({ error: "This cow still has calvings or offspring. Remove them first." });
    }
    res.status(500).json({ error: "Failed to delete cow" });
  }
});

export default router;