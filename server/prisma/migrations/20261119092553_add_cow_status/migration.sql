-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_cow" (
    "cow_id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "farm_id" INTEGER NOT NULL,
    "tag" TEXT NOT NULL,
    "birth_date" DATETIME NOT NULL,
    "sex" TEXT NOT NULL,
    "mother_id" INTEGER,
    "father_id" INTEGER,
    "status" TEXT NOT NULL DEFAULT 'on_farm',
    CONSTRAINT "cow_farm_id_fkey" FOREIGN KEY ("farm_id") REFERENCES "farm" ("farm_id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "cow_mother_id_fkey" FOREIGN KEY ("mother_id") REFERENCES "cow" ("cow_id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "cow_father_id_fkey" FOREIGN KEY ("father_id") REFERENCES "cow" ("cow_id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_cow" ("birth_date", "cow_id", "farm_id", "father_id", "mother_id", "sex", "tag") SELECT "birth_date", "cow_id", "farm_id", "father_id", "mother_id", "sex", "tag" FROM "cow";
DROP TABLE "cow";
ALTER TABLE "new_cow" RENAME TO "cow";
CREATE UNIQUE INDEX "cow_tag_key" ON "cow"("tag");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
