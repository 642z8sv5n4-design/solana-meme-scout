import assert from "node:assert/strict";
import { assessWalletBehavior, walletHistoryAddresses, mergeWalletSignatures, repeatedSuspectOutgoingLinks, transactionTokenFlow, walletAlertRate, aggregateHolderAccounts, selectWalletEvidenceSample, normalizeHeliusHistoryRecord } from "./wallet-audit-core.mjs";
const cases = [
  ["historique propre de 5 transactions", { usableTransactions: 5 }, "FIABLE"],
  ["historique insuffisant", { usableTransactions: 4 }, "INDÉTERMINÉ"],
  ["transactions manquantes : pas de FIABLE", { usableTransactions: 8, unavailableTransactions: 2 }, "INDÉTERMINÉ"],
  ["ventes répétées identifiées par swap", { usableTransactions: 5, tokenOutflows: 2, tokenSales: 2 }, "SUSPECT"],
  ["sorties token répétées sans swap identifié", { usableTransactions: 5, tokenOutflows: 2 }, "INDÉTERMINÉ"],
  ["échecs répétés sans signal comportemental", { usableTransactions: 5, failedTransactions: 2 }, "INDÉTERMINÉ"],
  ["transactions échouées seules", { usableTransactions: 0, failedTransactions: 5 }, "INDÉTERMINÉ"],
  ["un seul échec ne suffit pas à accuser", { usableTransactions: 4, failedTransactions: 1 }, "INDÉTERMINÉ"],
  ["sortie SOL importante isolée insuffisante", { usableTransactions: 5, solIn: 0.2, solOut: 8 }, "INDÉTERMINÉ"],
  ["sorties SOL avec ventes répétées identifiées", { usableTransactions: 5, tokenOutflows: 2, tokenSales: 2, solIn: 0.2, solOut: 8 }, "SUSPECT"],
  ["signal isolé insuffisant", { usableTransactions: 1, solIn: 0, solOut: 8 }, "INDÉTERMINÉ"],
  ["transferts répétés sans contrepartie suspecte", { usableTransactions: 5, tokenOutflows: 2, repeatedOutgoingCounterparty: true }, "INDÉTERMINÉ"],
  ["transferts répétés liés à un wallet suspect", { usableTransactions: 5, tokenOutflows: 2, repeatedOutgoingCounterparty: true, linkedToSuspectWallet: true }, "SUSPECT"],
  ["lien avec wallet suspect", { usableTransactions: 5, linkedToSuspectWallet: true }, "SUSPECT"],
  ["une seule vente identifiée reste prudente", { usableTransactions: 5, tokenOutflows: 1, tokenSales: 1 }, "FIABLE"],
  ["historique vide", {}, "INDÉTERMINÉ"]
];
for (const [name, input, expected] of cases) {
  const result = assessWalletBehavior(input);
  assert.equal(result.status, expected, name + ": mauvais statut");
  assert.ok(result.reason.length > 10, name + ": justification absente");
  assert.ok(Number.isFinite(result.reliabilityScore) && result.reliabilityScore >= 0 && result.reliabilityScore <= 100, name + ": score invalide");
  assert.ok(Number.isFinite(result.confidencePct) && result.confidencePct >= 0 && result.confidencePct <= 100, name + ": confiance invalide");
  if (expected === "INDÉTERMINÉ") assert.equal(result.reliabilityScore, 50, name + ": score neutre attendu sans preuve suffisante");
  if (expected === "FIABLE") assert.ok(result.reliabilityScore >= 70, name + ": score FIABLE trop bas");
  if (expected === "SUSPECT") assert.ok(result.reliabilityScore < 50, name + ": score SUSPECT doit rester sous 50");
  if (name.startsWith("transactions manquantes")) assert.ok(result.confidencePct < 95, name + ": les données manquantes doivent réduire la confiance");
  console.log("PASS", name, "=>", result.status, result.reliabilityScore + "/100", "confiance", result.confidencePct + "%");
}

const heliusFullRecord = {
  slot: 123,
  transactionIndex: 4,
  transaction: { signatures: ["helius-signature-1"], message: { accountKeys: [] } },
  meta: { err: null },
  blockTime: 1700000000
};
assert.deepEqual(normalizeHeliusHistoryRecord(heliusFullRecord), {
  signature: "helius-signature-1",
  blockTime: 1700000000,
  err: null,
  raw: heliusFullRecord
});
assert.equal(normalizeHeliusHistoryRecord({ signature: "legacy-signature", blockTime: 10 }).signature, "legacy-signature");
assert.equal(normalizeHeliusHistoryRecord({ transaction: { message: {} }, meta: {} }), null);
console.log("PASS Helius getTransactionsForAddress full schema: signature extracted from transaction.signatures[0]");

const prepared = [
  { address: "ownerA", walletAddress: "ownerA", holderAccount: "splA", technical: false },
  { address: "ownerB", walletAddress: "ownerB", holderAccount: "ownerB", technical: false },
  { address: "program", walletAddress: "program", holderAccount: "splProgram", technical: true }
];
assert.deepEqual(walletHistoryAddresses(prepared), ["ownerA", "splA", "ownerB"]);
console.log("PASS historique détenteur : propriétaire + compte SPL recherchés");

const signatures = new Map([
  ["ownerA", [{ signature: "sig-owner", blockTime: 10 }]],
  ["splA", [{ signature: "sig-token", blockTime: 20 }, { signature: "sig-owner", blockTime: 10 }]]
]);
assert.deepEqual(mergeWalletSignatures(prepared[0], signatures).map(x => x.signature), ["sig-token", "sig-owner"]);
console.log("PASS historique fusionné : signatures du propriétaire et du compte SPL dédupliquées");
const multiAtaWallet = {
  address: "ownerC", walletAddress: "ownerC",
  holderAccount: "ataC1", holderAccounts: ["ataC1", "ataC2", "ataC3"],
  tokenAccountAddress: "ataC2", technical: false
};
assert.deepEqual(walletHistoryAddresses([multiAtaWallet]), ["ownerC", "ataC1", "ataC2", "ataC3"]);
const multiAtaSignatures = new Map([
  ["ownerC", [{ signature: "owner-tx", blockTime: 1 }]],
  ["ataC1", [{ signature: "ata-one", blockTime: 3 }]],
  ["ataC2", [{ signature: "ata-two", blockTime: 4 }]],
  ["ataC3", [{ signature: "ata-three", blockTime: 2 }]]
]);
assert.deepEqual(
  mergeWalletSignatures(multiAtaWallet, multiAtaSignatures).map(x => x.signature),
  ["ata-two", "ata-one", "ata-three", "owner-tx"]
);
console.log("PASS holder multi-ATA : toutes les adresses SPL du même propriétaire sont suivies et fusionnées");


const suspectStatuses = new Map([["suspect", "SUSPECT"]]);
assert.deepEqual(repeatedSuspectOutgoingLinks([
  { direction: "ENTRANT", counterparty: "suspect" }
], suspectStatuses, 5), []);
assert.deepEqual(repeatedSuspectOutgoingLinks([
  { direction: "SORTANT", counterparty: "suspect" }
], suspectStatuses, 5), []);
assert.deepEqual(repeatedSuspectOutgoingLinks([
  { direction: "SORTANT", counterparty: "suspect" },
  { direction: "SORTANT", counterparty: "suspect" }
], suspectStatuses, 2), []);
assert.deepEqual(repeatedSuspectOutgoingLinks([
  { direction: "SORTANT", counterparty: "suspect" },
  { direction: "SORTANT", counterparty: "suspect" }
], suspectStatuses, 3), ["suspect"]);

assert.deepEqual(repeatedSuspectOutgoingLinks([
  { signature: "same-tx", direction: "SORTANT", counterparty: "suspect" },
  { signature: "same-tx", direction: "SORTANT", counterparty: "suspect" }
], suspectStatuses, 5), []);
assert.deepEqual(repeatedSuspectOutgoingLinks([
  { signature: "tx-one", direction: "SORTANT", counterparty: "suspect" },
  { signature: "tx-two", direction: "SORTANT", counterparty: "suspect" }
], suspectStatuses, 5), ["suspect"]);
console.log("PASS lien suspect : deux sorties répétées + historique exploitable requis");

console.log("Tous les tests unitaires de comportement wallet sont réussis :", cases.length + 3);

const transferTx = {
  transaction: { message: { accountKeys: ["ownerA", "ataA", "ataB"], instructions: [
    { programId: "Tokenkeg", parsed: { type: "transferChecked", info: {
      source: "ataA", destination: "ataB", authority: "ownerA", mint: "mintA", tokenAmount: { uiAmountString: "25" }
    } } }
  ] } },
  meta: {
    preTokenBalances: [{ accountIndex: 1, mint: "mintA", owner: "ownerA", uiTokenAmount: { uiAmountString: "100" } }],
    postTokenBalances: [{ accountIndex: 1, mint: "mintA", owner: "ownerA", uiTokenAmount: { uiAmountString: "75" } }]
  }
};
const transferOutFlow = transactionTokenFlow(transferTx, "mintA", "ownerA");
assert.equal(transferOutFlow.in, false);
assert.equal(transferOutFlow.out, true);
assert.equal(transferOutFlow.swap, false);
const unrelatedMintFlow = transactionTokenFlow(transferTx, "mintB", "ownerA");
assert.equal(unrelatedMintFlow.in, false);
assert.equal(unrelatedMintFlow.out, false);
assert.equal(unrelatedMintFlow.swap, false);
const incomingTx = {
  transaction: { message: { accountKeys: ["ownerA", "ataA", "ataB"], instructions: [
    { parsed: { type: "transfer", info: { source: "ataB", destination: "ataA", authority: "ownerB", mint: "mintA" } } }
  ] } },
  meta: { preTokenBalances: [], postTokenBalances: [
    { accountIndex: 1, mint: "mintA", owner: "ownerA", uiTokenAmount: { uiAmountString: "5" } }
  ] }
};
const transferInFlow = transactionTokenFlow(incomingTx, "mintA", "ownerA");
assert.equal(transferInFlow.in, true);
assert.equal(transferInFlow.out, false);
assert.equal(transferInFlow.swap, false);
console.log("PASS détection des transferts SPL sortants/entrants par instructions et mint exact");


import { walletIndicatorCoverage, walletHolderLimit } from "./wallet-audit-core.mjs";
const coverage50 = walletIndicatorCoverage([
  ...Array.from({ length: 16 }, (_, i) => ({ role: "DÉTENTEUR", historySampled: 3, address: "holder-" + i })),
  ...Array.from({ length: 4 }, (_, i) => ({ role: "DÉTENTEUR", historySampled: 0, address: "empty-" + i })),
  { role: "CRÉATEUR", historySampled: 10, address: "creator" },
  { role: "DÉTENTEUR", technicalAccount: true, historySampled: 0, address: "pool" }
], 2_500_000);
assert.equal(coverage50.percent, 80);
assert.equal(coverage50.meetsTarget, true);
assert.equal(coverage50.holders, 20);
const coverageBelow = walletIndicatorCoverage([
  ...Array.from({ length: 9 }, (_, i) => ({ role: "DÉTENTEUR", historySampled: 3, address: "holder-" + i })),
  ...Array.from({ length: 11 }, (_, i) => ({ role: "DÉTENTEUR", historySampled: 0, address: "empty-" + i }))
], 2_500_000);
assert.equal(coverageBelow.percent, 45);
assert.equal(coverageBelow.meetsTarget, false);
assert.equal(walletIndicatorCoverage([{ role: "DÉTENTEUR", historySampled: 3 }], 1_900_000).targetPercent, null);
const swapMint = "MintTest111111111111111111111111111111111";
const quoteMint = "QuoteTest11111111111111111111111111111111";
const swapWallet = "WalletTest11111111111111111111111111111111";
const tokenAta = "TokenAtaTest111111111111111111111111111111";
const quoteAta = "QuoteAtaTest111111111111111111111111111111";
const poolAta = "PoolAtaTest111111111111111111111111111111";
const jupiterProgram = "JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4";
const makeFlowTx = ({ dex = false, quoteIn = false, solIn = false, tokenIn = false } = {}) => ({
  transaction: { message: { accountKeys: [swapWallet, tokenAta, quoteAta, poolAta], instructions: [
    { programId: dex ? jupiterProgram : "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA" },
    { programId: "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA", parsed: { type: "transferChecked", info: { source: tokenIn ? poolAta : tokenAta, destination: tokenIn ? tokenAta : poolAta, authority: tokenIn ? "PoolAuthorityTest111111111111111111111111" : swapWallet, mint: swapMint } } }
  ] } },
  meta: {
    preBalances: [1_000_000_000, 0, 0, 0],
    postBalances: [solIn ? 2_000_000_000 : (tokenIn ? 500_000_000 : 1_000_000_000), 0, 0, 0],
    preTokenBalances: [
      { accountIndex: 1, mint: swapMint, owner: swapWallet, uiTokenAmount: { uiAmountString: tokenIn ? "0" : "10" } },
      { accountIndex: 2, mint: quoteMint, owner: swapWallet, uiTokenAmount: { uiAmountString: quoteIn ? "0" : "5" } }
    ],
    postTokenBalances: [
      { accountIndex: 1, mint: swapMint, owner: swapWallet, uiTokenAmount: { uiAmountString: tokenIn ? "10" : "0" } },
      { accountIndex: 2, mint: quoteMint, owner: swapWallet, uiTokenAmount: { uiAmountString: quoteIn ? "5" : "5" } }
    ],
    innerInstructions: []
  }
});
const plainTransferFlow = transactionTokenFlow(makeFlowTx(), swapMint, swapWallet);
assert.equal(plainTransferFlow.out, true);
assert.equal(plainTransferFlow.swap, false, "un transfert SPL ordinaire ne doit pas être interprété comme une vente");
const unpairedDexFlow = transactionTokenFlow(makeFlowTx({ dex: true }), swapMint, swapWallet);
assert.equal(unpairedDexFlow.swap, false, "un appel DEX sans flux d'actif entrant ne suffit pas à prouver un swap");
const identifiedSellFlow = transactionTokenFlow(makeFlowTx({ dex: true, solIn: true }), swapMint, swapWallet);
assert.equal(identifiedSellFlow.out, true);
assert.equal(identifiedSellFlow.swap, true, "un flux sortant associé à un programme DEX et à un retour SOL peut être identifié comme swap");
const identifiedBuyFlow = transactionTokenFlow(makeFlowTx({ dex: true, tokenIn: true, quoteIn: true }), swapMint, swapWallet);
assert.equal(identifiedBuyFlow.in, true);
assert.equal(identifiedBuyFlow.swap, true, "un flux entrant associé à un programme DEX et à une sortie d'actif peut être identifié comme swap");

const coverageLowCapShort = walletIndicatorCoverage([{ role: "DÉTENTEUR", historySampled: 3 }], 400_000);
assert.equal(coverageLowCapShort.targetHolders, 10);
assert.equal(coverageLowCapShort.percent, 10);
const coverageMidCapShort = walletIndicatorCoverage([{ role: "DÉTENTEUR", historySampled: 3 }], 1_900_000);
assert.equal(coverageMidCapShort.targetHolders, 20);
assert.equal(coverageMidCapShort.percent, 5);
assert.equal(walletHolderLimit(499_999), 10);
assert.equal(walletHolderLimit(500_000), 20);
assert.equal(walletHolderLimit(null), 20);
assert.equal(walletHolderLimit(undefined), 20);
assert.equal(walletHolderLimit(2_000_000), 20);
const coverageExactly50 = walletIndicatorCoverage([...Array.from({length:10},(_,i)=>({role:"DÉTENTEUR",historySampled:3,address:"ok"+i})),...Array.from({length:10},(_,i)=>({role:"DÉTENTEUR",historySampled:0,address:"miss"+i}))],2_000_000);
assert.equal(coverageExactly50.percent,50);
assert.equal(coverageExactly50.meetsTarget,true);
const coverageShortSample = walletIndicatorCoverage([
  { role: "DÉTENTEUR", historySampled: 3, address: "only-known-1" },
  { role: "DÉTENTEUR", historySampled: 0, address: "only-known-2" }
], 2_500_000);
assert.equal(coverageShortSample.holders, 2);
assert.equal(coverageShortSample.targetHolders, 20);
assert.equal(coverageShortSample.percent, 5);
assert.equal(coverageShortSample.actualPercent, 50);
assert.equal(coverageShortSample.meetsTarget, false);
const coveragePartialRanking = walletIndicatorCoverage(
  Array.from({ length: 20 }, (_, i) => ({ role: "DÉTENTEUR", historySampled: 5, address: "partial-" + i })),
  2_500_000,
  false
);
assert.equal(coveragePartialRanking.percent, 100);
assert.equal(coveragePartialRanking.rankingComplete, false);
assert.equal(coveragePartialRanking.meetsTarget, false);
console.log("PASS couverture factuelle wallet : seuil 50 % pour tokens >= 2 M$, sans compter créateur ni comptes techniques");


const alertRate = walletAlertRate([
  { role: "DÉTENTEUR", status: "SUSPECT" },
  { role: "DÉTENTEUR", status: "SUSPECT" },
  { role: "DÉTENTEUR", status: "FIABLE" },
  { role: "DÉTENTEUR", status: "INDÉTERMINÉ" },
  { role: "CRÉATEUR", status: "SUSPECT" },
  { role: "DÉTENTEUR", technicalAccount: true, status: "SUSPECT" }
]);
assert.deepEqual(alertRate, {
  holders: 4, suspect: 2, reliable: 1, indeterminate: 1, conclusive: 3,
  alertRatePct: 67, alertSharePct: 50,
  denominator: "SUSPECT + FIABLE; INDÉTERMINÉ exclu du taux, affiché séparément"
});
assert.equal(walletAlertRate([{ role: "DÉTENTEUR", status: "INDÉTERMINÉ" }]).alertRatePct, null);
console.log("PASS taux d'alerte : suspects / verdicts concluants, indéterminés et comptes techniques exclus du dénominateur");

const ranked = aggregateHolderAccounts([
  { address: "ata-a1", owner: "owner-a", holderAccount: "ata-a1", holderAccounts: ["ata-a1", "ata-a3"], pct: 4, classificationKnown: true },
  { address: "owner-b", pct: 8, classificationKnown: true },
  { address: "ata-a2", owner: "owner-a", holderAccount: "ata-a2", pct: 7, classificationKnown: true },
  { address: "pool", pct: 99, technical: true },
  { address: "owner-c", pct: 5, classificationKnown: false }
], 2);
assert.deepEqual(ranked.map(x => x.address), ["owner-a", "owner-b"]);
assert.equal(ranked[0].pct, 11);
assert.deepEqual(ranked[0].holderAccounts, ["ata-a1", "ata-a3", "ata-a2"]);
assert.equal(ranked[0].role, "DÉTENTEUR");
assert.equal(aggregateHolderAccounts([{ address: "owner-c", pct: 5, classificationKnown: false }], 20)[0].role, "NON_RÉSOLU");
const mixedResolution = aggregateHolderAccounts([
  { address: "ata-known", owner: "owner-mixed", pct: 2, classificationKnown: true },
  { address: "ata-unknown", owner: "owner-mixed", pct: 3, classificationKnown: false }
], 20)[0];
assert.equal(mixedResolution.classificationKnown, false);
assert.equal(mixedResolution.role, "NON_RÉSOLU");
console.log("PASS classement Top N : agrégation multi-ATA avant sélection, comptes techniques exclus");

const evidenceSignatures=Array.from({length:10},(_,i)=>({signature:"sig-"+i,err:null}));
const evidenceTxs=new Map([
  ["sig-0",null],["sig-1",null],["sig-2",null],
  ["sig-3",{meta:{err:null}}],["sig-4",null],
  ["sig-5",{meta:{err:null}}],["sig-6",{meta:{err:null}}],
  ["sig-7",{meta:{err:null}}],["sig-8",{meta:{err:null}}],["sig-9",{meta:{err:null}}]
]);
const evidence=selectWalletEvidenceSample(evidenceSignatures,evidenceTxs,5,10);
assert.equal(evidence.sample.length,5);
assert.equal(evidence.sample[0].signature.signature,"sig-3");
assert.equal(evidence.unavailable,0);
const evidenceShort=selectWalletEvidenceSample(evidenceSignatures,new Map(),5,10);
assert.equal(evidenceShort.sample.length,0);
assert.equal(evidenceShort.unavailable,5);
console.log("PASS historique wallet : transactions inaccessibles sautées au profit de signatures suivantes, sans masquer les manquantes");
