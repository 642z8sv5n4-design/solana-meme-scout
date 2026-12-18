export function assessWalletBehavior(input = {}) {
  const usable = Math.max(0, Number(input.usableTransactions) || 0);
  const failed = Math.max(0, Number(input.failedTransactions) || 0);
  const unavailable = Math.max(0, Number(input.unavailableTransactions) || 0);
  const tokenOut = Math.max(0, Number(input.tokenOutflows) || 0);
  const solIn = Math.max(0, Number(input.solIn) || 0);
  const solOut = Math.max(0, Number(input.solOut) || 0);
  const repeatedTransfers = input.repeatedOutgoingCounterparty === true;
  const linkedToSuspect = input.linkedToSuspectWallet === true;
  const abnormalSolOut = solOut >= 5 && solOut > Math.max(solIn * 4, 2);
  const signals = [];
  if (tokenOut >= 2) signals.push("ventes/sorties répétées du token (" + tokenOut + ")");
  if (failed >= 2) signals.push("transactions échouées répétées (" + failed + ")");
  if (abnormalSolOut) signals.push("sorties SOL anormalement élevées (" + solOut.toFixed(3) + " SOL)");
  if (repeatedTransfers) signals.push("transferts sortants répétés vers la même adresse");
  if (linkedToSuspect) signals.push("lien de transfert direct avec un wallet déjà classé SUSPECT");
  if (signals.length) return { status: "SUSPECT", reason: "Signal(s) transactionnel(s) à risque observé(s) : " + signals.join(" ; ") + "." };
  if (usable >= 5 && failed === 0 && unavailable === 0 && tokenOut <= 1) return { status: "FIABLE", reason: "Historique de " + usable + " transactions exploitables examiné : aucun signal suspect détecté dans cet échantillon. Ce n'est pas une garantie." };
  const missing = [];
  if (usable < 5) missing.push(usable + " transaction(s) exploitable(s), 5 nécessaires pour conclure");
  if (failed) missing.push(failed + " transaction(s) échouée(s)");
  if (unavailable) missing.push(unavailable + " transaction(s) non récupérée(s) : historique incomplet");
  if (tokenOut === 1) missing.push("une sortie du token observée, contexte insuffisant");
  return { status: "INDÉTERMINÉ", reason: "Données insuffisantes ou ambiguës : " + (missing.join(" ; ") || "historique incomplet") + "." };
}

export function walletHistoryAddresses(prepared = []) {
  return [...new Set(prepared
    .filter(x => !x.technical)
    .flatMap(x => [
      x.walletAddress || x.address,
      x.holderAccount || (x.tokenAccount ? x.address : null)
    ])
    .filter(Boolean))];
}

export function mergeWalletSignatures(wallet, signatureMap) {
  const ownerAddress = wallet.walletAddress || wallet.address;
  const tokenAccountAddress = wallet.holderAccount || (wallet.tokenAccount ? wallet.address : null);
  const merged = [
    ...(signatureMap.get(ownerAddress) || []),
    ...(tokenAccountAddress && tokenAccountAddress !== ownerAddress
      ? (signatureMap.get(tokenAccountAddress) || [])
      : [])
  ];
  return [...new Map(merged.filter(x => x?.signature).map(x => [x.signature, x])).values()]
    .sort((a, b) => (Number(b.blockTime) || 0) - (Number(a.blockTime) || 0));
}

export function repeatedSuspectOutgoingLinks(transfers, statusByAddress, usableTransactions = 0) {
  if (usableTransactions < 3) return [];
  const counts = {};
  for (const transfer of transfers || []) {
    if (transfer?.direction !== "SORTANT") continue;
    const address = transfer.counterparty;
    if (!address || statusByAddress.get(address) !== "SUSPECT") continue;
    counts[address] = (counts[address] || 0) + 1;
  }
  return Object.entries(counts)
    .filter(([, count]) => count >= 2)
    .map(([address]) => address);
}
