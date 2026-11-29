// Etapa 10 — o mapeamento da fonte banco preserva o apelido de busca da projeção pública.
import test from "node:test";
import assert from "node:assert/strict";
import { professionalFromPublic } from "../../lib/source/mappers";

test("professionalFromPublic mantém aliases da projeção pública", () => {
  const withAlias = professionalFromPublic({ slug: "dr-matheus-lopes-sansoni-cirurgia-piumhi", data: { name: "Dr. Matheus Lopes Sansoni", aliases: ["Dr. Matheus Sansoni"] } });
  assert.deepEqual(withAlias.aliases, ["Dr. Matheus Sansoni"]);
  const without = professionalFromPublic({ slug: "outro", data: { name: "Outro" } });
  assert.equal(without.aliases, undefined);
});
