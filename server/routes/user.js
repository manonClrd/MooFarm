import express from "express";
import prisma from "../prismaClient.js";
import { requireFarmMember, toInt } from "../middleware/farmAccess.js";

const router = express.Router();

// Cette route est en LECTURE SEULE et limitée à MA ferme.
// - créer un compte : POST /auth/register
// - changer son mot de passe : POST /auth/change-password
// - désactiver / supprimer un membre de sa ferme (admin) : /team
// Les anciennes routes POST / PUT / PATCH / DELETE /user permettaient de modifier ou supprimer
// n'importe quel compte (autre ferme, passage en admin...) : elles ont été retirées.
router.use(requireFarmMember);

// Les champs d'un utilisateur qu'on renvoie (jamais le mot de passe)
const select = {
  user_id: true,
  firstname: true,
  lastname: true,
  username: true,
  role: true,
  active: true,
  approved: true,
  farm_id: true,
  farm: { select: { farm_id: true, name: true, location: true } },
};

// GET /user - les utilisateurs de MA ferme. Filtre possible : /user?role=admin
router.get("/", async (req, res) => {
  try {
    const where = { farm_id: req.user.farm_id };
    if (req.query.role) where.role = String(req.query.role);
    res.json(await prisma.user.findMany({ where, select }));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to fetch users" });
  }
});

// GET /user/:id - un utilisateur de MA ferme (un autre : 404, comme s'il n'existait pas)
router.get("/:id", async (req, res) => {
  try {
    const id = toInt(req.params.id);
    if (id === null) return res.status(400).json({ error: "Invalid user id" });
    const user = await prisma.user.findFirst({
      where: { user_id: id, farm_id: req.user.farm_id },
      select,
    });
    if (!user) return res.status(404).json({ error: "User not found" });
    res.json(user);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to fetch user" });
  }
});

// GET /user/:id/farm - la ferme d'un utilisateur de MA ferme
router.get("/:id/farm", async (req, res) => {
  try {
    const id = toInt(req.params.id);
    if (id === null) return res.status(400).json({ error: "Invalid user id" });
    const user = await prisma.user.findFirst({
      where: { user_id: id, farm_id: req.user.farm_id },
      select: { farm: true },
    });
    if (!user) return res.status(404).json({ error: "User not found" });
    res.json(user.farm);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to fetch farm" });
  }
});

export default router;
