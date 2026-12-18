import assert from "node:assert/strict";
import { assessWalletBehavior } from "./wallet-audit-core.mjs";
const cases = [
  ["historique propre de 5 transactions", { usableTransactions: 5 }, "FIABLE"],
  ["historique insuffisant", { usableTransactions: 4 }, "INDÉTERMINÉ"],
  ["transactions manquantes : pas de FIABLE", { usableTransactions: 8, unavailableTransactions: 2 }, "INDÉTERMINÉ"],
  ["ventes répétées", { usableTransactions: 5, tokenOutflows: 2 }, "SUSPECT"],
  ["échecs répétés", { usableTransactions: 5, failedTransactions: 2 }, "SUSPECT"],
  ["un seul échec ne suffit pas à accuser", { usableTransactions: 4, failedTransactions: 1 }, "INDÉTERMINÉ"],
  ["sorties SOL anormales", { usableTransactions: 5, solIn: 0.2, solOut: 8 }, "SUSPECT"],
  ["transferts sortants répétés", { usableTransactions: 5, repeatedOutgoingCounterparty: true }, "SUSPECT"],
  ["lien avec wallet suspect", { usableTransactions: 5, linkedToSuspectWallet: true }, "SUSPECT"],
  ["une seule vente reste prudente", { usableTransactions: 5, tokenOutflows: 1 }, "FIABLE"],
  ["historique vide", {}, "INDÉTERMINÉ"]
];
for (const [name, input, expected] of cases) {
  const result = assessWalletBehavior(input);
  assert.equal(result.status, expected, name + ": mauvais statut");
  assert.ok(result.reason.length > 10, name + ": justification absente");
  console.log("PASS", name, "=>", result.status);
}
console.log("Tous les tests unitaires de comportement wallet sont réussis :", cases.length);
