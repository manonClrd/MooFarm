import crypto from "crypto";
import express from "express";
import bcrypt from "bcrypt";
import prisma from "../prismaClient.js";
import { authenticate, signToken, TOKEN_TTL } from "../middleware/auth.js";

const router = express.Router();

const SALT_ROUNDS = 10;
const MIN_PASSWORD_LENGTH = 8;

// Hash factice : on compare toujours un mot de passe, même si le username n'existe pas,
// pour que le temps de réponse ne révèle pas quels usernames existent.
const DUMMY_HASH = bcrypt.hashSync("not-a-real-password", SALT_ROUNDS);

// Durée de vie du refresh token, en jours (configurable avec REFRESH_TOKEN_DAYS dans .env)
const REFRESH_TOKEN_DAYS = Number(process.env.REFRESH_TOKEN_DAYS) || 7;

const sanitize = ({ password, ...rest }) => rest;

// Un refresh token est une chaîne aléatoire de 48 octets. Seul son hash SHA-256 est enregistré
// en base : si la base fuit, les tokens qu'elle contient ne sont pas utilisables.
const hashToken = (token) => crypto.createHash("sha256").update(token).digest("hex");

const issueRefreshToken = async (user_id) => {
  // ménage : on supprime les refresh tokens expirés de cet utilisateur
  await prisma.refreshToken.deleteMany({ where: { user_id, expires_at: { lt: new Date() } } });

  const token = crypto.randomBytes(48).toString("base64url");
  await prisma.refreshToken.create({
    data: {
      user_id,
      token_hash: hashToken(token),
      expires_at: new Date(Date.now() + REFRESH_TOKEN_DAYS * 24 * 60 * 60 * 1000),
    },
  });
  return token;
};

const revokeAllTokensOf = (user_id) =>
  prisma.refreshToken.updateMany({ where: { user_id, revoked_at: null }, data: { revoked_at: new Date() } });

const include = {
  farm: { select: { farm_id: true, name: true, location: true } },
};

// token = access token (court), refresh_token = pour en obtenir un nouveau sans se reconnecter
const authResponse = async (user) => ({
  token: signToken(user),
  token_type: "Bearer",
  expires_in: TOKEN_TTL,
  refresh_token: await issueRefreshToken(user.user_id),
  user: sanitize(user),
});

// POST /auth/register - inscription publique
// Il faut choisir une ferme :
//   - { ..., farm_id: 2 }                       -> rejoint la ferme existante, rôle "user"
//   - { ..., new_farm: { name, location } }     -> crée sa ferme, rôle "admin"
// Le rôle est donc décidé par le serveur, jamais par le client.
router.post("/register", async (req, res) => {
  try {
    const { firstname, lastname, username, password, farm_id, new_farm } = req.body;

    if (!firstname || !lastname || !username || !password) {
      return res
        .status(400)
        .json({ error: "Missing required fields: firstname, lastname, username, password" });
    }
    if (password.length < MIN_PASSWORD_LENGTH) {
      return res
        .status(400)
        .json({ error: `Password must be at least ${MIN_PASSWORD_LENGTH} characters` });
    }

    const joining = farm_id !== undefined && farm_id !== null;
    const creating = new_farm !== undefined && new_farm !== null;
    if (joining === creating) {
      return res.status(400).json({
        error: "Choose a farm: send farm_id to join one, or new_farm { name, location } to create one",
      });
    }

    let farm, role;
    // Créer sa ferme => admin, accepté d'office. Rejoindre une ferme => "user" EN ATTENTE :
    // aucun accès tant que l'admin de cette ferme n'a pas accepté le compte.
    let approved = true;
    if (creating) {
      const name = typeof new_farm.name === "string" ? new_farm.name.trim() : "";
      const location = typeof new_farm.location === "string" ? new_farm.location.trim() : "";
      if (!name || !location) {
        return res.status(400).json({ error: "new_farm needs a name and a location" });
      }
      farm = { create: { name, location } }; // ferme créée en même temps que l'utilisateur
      role = "admin";
    } else {
      const id = Number(farm_id);
      if (!Number.isInteger(id)) {
        return res.status(400).json({ error: "farm_id must be an integer" });
      }
      farm = { connect: { farm_id: id } };
      role = "user";
      approved = false;
    }

    // Une seule requête Prisma : si une étape échoue, ni la ferme ni l'utilisateur ne sont créés
    const user = await prisma.user.create({
      data: {
        firstname,
        lastname,
        username,
        password: await bcrypt.hash(password, SALT_ROUNDS),
        role,
        approved,
        farm,
      },
      include,
    });

    // Compte en attente : pas de token. Il pourra se connecter une fois accepté par l'admin.
    if (!approved) {
      return res.status(202).json({
        pending: true,
        message: "Your account has been created. You can log in once the admin of the farm has accepted it.",
        user: sanitize(user),
      });
    }
    res.status(201).json(await authResponse(user));
  } catch (err) {
    console.error(err);
    if (err.code === "P2002") {
      return res.status(409).json({ error: "Username already exists" });
    }
    if (err.code === "P2025") {
      return res.status(404).json({ error: "Farm not found" });
    }
    res.status(500).json({ error: "Failed to register" });
  }
});

// POST /auth/login - renvoie un access token (JWT) et un refresh token
router.post("/login", async (req, res) => {
  try {
    const { username, password } = req.body;

    if (!username || !password) {
      return res.status(400).json({ error: "Missing required fields: username, password" });
    }

    const user = await prisma.user.findUnique({ where: { username }, include });
    const passwordOk = await bcrypt.compare(password, user ? user.password : DUMMY_HASH);

    // Même message dans les deux cas : on ne révèle pas si le username existe
    if (!user || !passwordOk) {
      return res.status(401).json({ error: "Invalid username or password" });
    }
    // Compte pas encore accepté par l'admin de sa ferme (le mot de passe est bon : on peut le lui dire)
    if (user.approved === false) {
      return res.status(403).json({
        error: "Your account is waiting for approval by the admin of your farm.",
        code: "PENDING_APPROVAL",
      });
    }
    // Compte désactivé par l'admin de la ferme (vérifié après le mot de passe, pour ne rien révéler aux inconnus)
    if (user.active === false) {
      return res.status(403).json({ error: "This account has been deactivated. Contact your farm admin." });
    }

    res.json(await authResponse(user));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to log in" });
  }
});

// POST /auth/refresh - échange un refresh token contre un nouvel access token ET un nouveau refresh token.
// Chaque refresh token ne sert qu'une fois (rotation). Si un token DÉJÀ UTILISÉ est présenté, il a peut-être
// été volé : on révoque alors tous les refresh tokens de l'utilisateur, il devra se reconnecter.
router.post("/refresh", async (req, res) => {
  try {
    const { refresh_token } = req.body;
    if (typeof refresh_token !== "string" || !refresh_token) {
      return res.status(400).json({ error: "Missing required field: refresh_token" });
    }

    const stored = await prisma.refreshToken.findUnique({ where: { token_hash: hashToken(refresh_token) } });
    if (!stored) {
      return res.status(401).json({ error: "Invalid refresh token" });
    }
    if (stored.expires_at < new Date()) {
      return res.status(401).json({ error: "Refresh token expired, please log in again" });
    }

    // On le marque comme utilisé EN UNE SEULE requête (revoked_at: null dans le where) :
    // si deux requêtes arrivent en même temps avec le même token, une seule gagne.
    const { count } = await prisma.refreshToken.updateMany({
      where: { token_id: stored.token_id, revoked_at: null },
      data: { revoked_at: new Date() },
    });
    if (count === 0) {
      await revokeAllTokensOf(stored.user_id);
      return res.status(401).json({ error: "Refresh token already used, please log in again" });
    }

    // On relit l'utilisateur : le nouveau token reflète son rôle et sa ferme actuels
    const user = await prisma.user.findUnique({ where: { user_id: stored.user_id }, include });
    if (!user) return res.status(401).json({ error: "User no longer exists" });
    if (user.active === false || user.approved === false) {
      await revokeAllTokensOf(user.user_id);
      return res.status(401).json({ error: "This account is not active" });
    }

    res.json(await authResponse(user));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to refresh the token" });
  }
});

// POST /auth/logout - révoque le refresh token (déconnexion réelle côté serveur).
// Pas besoin d'access token : il est peut-être déjà expiré. Répond toujours 204.
router.post("/logout", async (req, res) => {
  try {
    const { refresh_token } = req.body;
    if (typeof refresh_token === "string" && refresh_token) {
      await prisma.refreshToken.updateMany({
        where: { token_hash: hashToken(refresh_token), revoked_at: null },
        data: { revoked_at: new Date() },
      });
    }
    res.status(204).send();
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to log out" });
  }
});

// GET /auth/me - l'utilisateur correspondant au token
router.get("/me", authenticate, async (req, res) => {
  try {
    const user = await prisma.user.findUnique({
      where: { user_id: req.user.user_id },
      include,
    });
    // Utilisateur supprimé depuis l'émission du token
    if (!user) return res.status(401).json({ error: "User no longer exists" });
    if (user.active === false || user.approved === false) {
      return res.status(401).json({ error: "This account is not active" });
    }
    res.json(sanitize(user));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to fetch current user" });
  }
});

// POST /auth/change-password - changer son propre mot de passe
router.post("/change-password", authenticate, async (req, res) => {
  try {
    const { current_password, new_password } = req.body;

    if (!current_password || !new_password) {
      return res.status(400).json({ error: "Missing required fields: current_password, new_password" });
    }
    if (new_password.length < MIN_PASSWORD_LENGTH) {
      return res
        .status(400)
        .json({ error: `New password must be at least ${MIN_PASSWORD_LENGTH} characters` });
    }

    const user = await prisma.user.findUnique({ where: { user_id: req.user.user_id } });
    if (!user || user.active === false || user.approved === false) {
      return res.status(401).json({ error: "User no longer exists" });
    }

    if (!(await bcrypt.compare(current_password, user.password))) {
      return res.status(401).json({ error: "Current password is incorrect" });
    }

    await prisma.user.update({
      where: { user_id: user.user_id },
      data: { password: await bcrypt.hash(new_password, SALT_ROUNDS) },
    });
    await revokeAllTokensOf(user.user_id); // les autres appareils doivent se reconnecter
    res.status(204).send();
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to change password" });
  }
});

export default router;