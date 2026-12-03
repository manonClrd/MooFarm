import prisma from "../prismaClient.js";
import { authenticate } from "./auth.js";

// Lit l'utilisateur EN BASE à chaque requête (et pas seulement dans le token) :
// - un compte désactivé ou supprimé perd l'accès tout de suite, sans attendre l'expiration du JWT ;
// - un changement de rôle ou de ferme est pris en compte immédiatement.
// Après ce middleware, req.user = { user_id, role, farm_id } avec des valeurs fraîches.
const loadFreshUser = async (req, res, next) => {
  try {
    const user = await prisma.user.findUnique({
      where: { user_id: req.user.user_id },
      select: { user_id: true, role: true, farm_id: true, active: true, approved: true },
    });
    if (!user || user.active === false) {
      return res.status(401).json({ error: "Account not available" });
    }
    if (user.approved === false) {
      return res.status(403).json({ error: "Your account is waiting for approval by your farm admin" });
    }
    req.user = { user_id: user.user_id, role: user.role, farm_id: user.farm_id };
    next();
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to check your account" });
  }
};

// À mettre en tête d'un router : token valide + compte actif + utilisateur rattaché à une ferme.
export const requireFarmMember = [
  authenticate,
  loadFreshUser,
  (req, res, next) => {
    if (req.user.farm_id === null || req.user.farm_id === undefined) {
      return res.status(403).json({ error: "Your account is not linked to a farm" });
    }
    next();
  },
];

// Les visiteurs lisent, ils n'écrivent pas (même règle qu'avant, mais avec le rôle frais de la base)
export const noWriteForVisitors = (req, res, next) => {
  const isRead = ["GET", "HEAD", "OPTIONS"].includes(req.method);
  if (req.user.role === "visitor" && !isRead) {
    return res.status(403).json({ error: "Visitors have read-only access" });
  }
  next();
};

// Convertit une valeur en entier, ou null si ce n'est pas un entier valide
export const toInt = (value) => {
  if (value === undefined || value === null || value === "") return null;
  const n = Number(value);
  return Number.isInteger(n) ? n : null;
};

// Vrai si TOUTES les vaches de la liste existent et appartiennent à la ferme.
// Les null / undefined sont ignorés (mère, père, taureau, veau sont optionnels).
export const allCowsInFarm = async (ids, farm_id) => {
  const wanted = [...new Set(ids.filter((id) => id !== null && id !== undefined))];
  if (wanted.length === 0) return true;
  if (wanted.some((id) => !Number.isInteger(id))) return false;
  const found = await prisma.cow.count({ where: { cow_id: { in: wanted }, farm_id } });
  return found === wanted.length;
};
