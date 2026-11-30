import "dotenv/config";
import { definePrismaConfig } from "prisma/config";
import { defineConfig as ormConfig } from "@prisma/orm-postgres/config";
// The backend's one connection string (DATABASE_URL if set, otherwise built from DB_*)
import databaseUrlModule from "./config/databaseUrl.js";

const { buildDatabaseUrl } = databaseUrlModule;

export default definePrismaConfig({
  orm: ormConfig({
    contract: "./prisma/contract.prisma",
    db: {
      connection: buildDatabaseUrl(),
    },
  }),
});
