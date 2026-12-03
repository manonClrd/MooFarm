-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_user" (
    "user_id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "firstname" TEXT NOT NULL,
    "lastname" TEXT NOT NULL,
    "username" TEXT NOT NULL,
    "password" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "approved" BOOLEAN NOT NULL DEFAULT true,
    "farm_id" INTEGER,
    CONSTRAINT "user_farm_id_fkey" FOREIGN KEY ("farm_id") REFERENCES "farm" ("farm_id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_user" ("active", "farm_id", "firstname", "lastname", "password", "role", "user_id", "username") SELECT "active", "farm_id", "firstname", "lastname", "password", "role", "user_id", "username" FROM "user";
DROP TABLE "user";
ALTER TABLE "new_user" RENAME TO "user";
CREATE UNIQUE INDEX "user_username_key" ON "user"("username");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
