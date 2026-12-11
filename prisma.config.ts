import "dotenv/config";
import { defineConfig, env } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    // Use DIRECT_URL for schema/migrate commands when it's set (a direct,
    // non-pooled connection), falling back to DATABASE_URL otherwise.
    url: env("DIRECT_URL") ?? env("DATABASE_URL"),
  },
});
