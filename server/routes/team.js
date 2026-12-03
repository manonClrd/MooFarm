import express from "express";
import prisma from "../prismaClient.js";
import { authenticate } from "../middleware/auth.js";

const router = express.Router();

// Les champs d'un utilisateur qu'on renvoie (jamais le mot de passe)
const memberSelect = {
  user_id: true,
  firstname: true,
  lastname: true,
  username: true,
  role: true,
  active: true,
  approved: true, // false = demande d'inscription en attente
  farm_id: true,
};

// Seuls les admins de ferme passent. On relit l'utilisateur en base : le rôle écrit dans le token
// peut dater de quelques minutes, et ici on supprime des comptes, donc on vérifie à chaque fois.
const requireFarmAdmin = async (req, res, next) => {
  try {
    const admin = await prisma.user.findUnique({ where: { user_id: req.user.user_id } });
    if (!admin || admin.active === false || admin.approved === false) {
      return res.status(401).json({ error: "Account not available" });
    }
    if (admin.role !== "admin") {
      return res.status(403).json({ error: "Only admins can manage the team" });
    }
    if (admin.farm_id === null) {
      return res.status(400).json({ error: "Your account is not linked to a farm" });
    }
    req.admin = admin;
    next();
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to check your permissions" });
  }
};

// Charge l'utilisateur ciblé et refuse tout ce qui n'est pas permis
const loadMember = async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      return res.status(400).json({ error: "Invalid user id" });
    }
    const member = await prisma.user.findUnique({ where: { user_id: id }, select: memberSelect });

    // Un utilisateur d'une autre ferme est traité comme s'il n'existait pas
    if (!member || member.farm_id !== req.admin.farm_id) {
      return res.status(404).json({ error: "User not found" });
    }
    if (member.user_id === req.admin.user_id) {
      return res.status(400).json({ error: "You cannot do this on your own account" });
    }
    if (member.role === "admin") {
      return res.status(403).json({ error: "You cannot manage another admin" });
    }
    req.member = member;
    next();
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to fetch user" });
  }
};

// authenticate est répété ici au cas où index.js ne l'appliquerait pas au montage de /team
router.use(authenticate, requireFarmAdmin);

// GET /team - les utilisateurs de MA ferme
router.get("/", async (req, res) => {
  try {
    const members = await prisma.user.findMany({
      where: { farm_id: req.admin.farm_id },
      select: memberSelect,
      orderBy: [{ lastname: "asc" }, { firstname: "asc" }],
    });
    res.json(members);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to fetch the team" });
  }
});

// PATCH /team/:id
//   { "approved": true }  -> accepter une demande d'inscription (refuser = DELETE /team/:id)
//   { "active": false }   -> désactiver ou réactiver un compte déjà accepté
router.patch("/:id", loadMember, async (req, res) => {
  try {
    const { active, approved } = req.body;

    // Demande en attente : la seule action possible est l'accepter (ou la supprimer)
    if (req.member.approved === false) {
      if (approved !== true) {
        return res.status(409).json({ error: "This account is waiting for approval: accept it or delete it" });
      }
      const accepted = await prisma.user.update({
        where: { user_id: req.member.user_id },
        data: { approved: true },
        select: memberSelect,
      });
      return res.json(accepted);
    }

    if (approved !== undefined) {
      return res.status(400).json({ error: "This account is already accepted" });
    }
    if (typeof active !== "boolean") {
      return res.status(400).json({ error: "active must be true or false" });
    }

    const member = await prisma.user.update({
      where: { user_id: req.member.user_id },
      data: { active },
      select: memberSelect,
    });

    // Compte désactivé : ses refresh tokens sont révoqués, il ne peut plus se reconnecter.
    // Son access token en cours reste valable au plus quelques minutes (JWT_EXPIRES_IN).
    if (!active) {
      await prisma.refreshToken.updateMany({
        where: { user_id: member.user_id, revoked_at: null },
        data: { revoked_at: new Date() },
      });
    }
    res.json(member);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to update the user" });
  }
});

// DELETE /team/:id - supprimer définitivement un compte (ses refresh tokens partent avec lui)
router.delete("/:id", loadMember, async (req, res) => {
  try {
    await prisma.user.delete({ where: { user_id: req.member.user_id } });
    res.status(204).send();
  } catch (err) {
    console.error(err);
    if (err.code === "P2025") {
      return res.status(404).json({ error: "User not found" });
    }
    res.status(500).json({ error: "Failed to delete the user" });
  }
});

export default router;