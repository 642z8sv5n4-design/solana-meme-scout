export function assessWalletBehavior(input = {}) {
  const usable = Math.max(0, Number(input.usableTransactions) || 0);
  const failed = Math.max(0, Number(input.failedTransactions) || 0);
  const unavailable = Math.max(0, Number(input.unavailableTransactions) || 0);
  const tokenOut = Math.max(0, Number(input.tokenOutflows) || 0);
  const tokenSales = Math.max(0, Number(input.tokenSales) || 0);
  const solIn = Math.max(0, Number(input.solIn) || 0);
  const solOut = Math.max(0, Number(input.solOut) || 0);
  const repeatedTransfers = input.repeatedOutgoingCounterparty === true;
  const linkedToSuspect = input.linkedToSuspectWallet === true;
  const abnormalSolOut = solOut >= 5 && solOut > Math.max(solIn * 4, 2);
  const signals = [];
  if (tokenSales >= 2) signals.push("swaps sortants identifiés du token (" + tokenSales + ")");
  if (abnormalSolOut) signals.push("sorties SOL anormalement élevées (" + solOut.toFixed(3) + " SOL)");
  if (linkedToSuspect) signals.push("lien de transfert direct avec un wallet déjà classé SUSPECT");
  const attempted = usable + failed + unavailable;
  const retrievalCompleteness = attempted ? usable / attempted : 0;
  const evidenceDepth = Math.min(1, usable / 5);
  const confidencePct = Math.round(100 * evidenceDepth * retrievalCompleteness * (usable >= 5 ? 0.95 : 0.7));
  // A large aggregate SOL outflow alone can be a legitimate payment or withdrawal.
  // Ordinary token transfers are not sales. Repeated generic outflows stay
  // INDÉTERMINÉ unless swaps are identified or repeated links to a suspect exist.
  const supportedSuspiciousBehavior = tokenSales >= 2 || linkedToSuspect;
  if (supportedSuspiciousBehavior && usable >= 3) return {
    status: "SUSPECT",
    reliabilityScore: Math.max(5, Math.min(49, 45 - signals.length * 10)),
    confidencePct,
    scoreMeaning: "Score heuristique de comportement observé, pas une probabilité de fraude.",
    reason: "Signal(s) transactionnel(s) à risque observé(s) : " + signals.join(" ; ") + "."
  };
  if (usable >= 5 && failed === 0 && unavailable === 0 && tokenOut <= 1 && tokenSales <= 1 && !repeatedTransfers && !abnormalSolOut) return {
    status: "FIABLE",
    reliabilityScore: Math.min(95, 70 + Math.max(0, usable - 5) * 2),
    confidencePct,
    scoreMeaning: "Aucun signal suspect détecté dans l'échantillon ; ce score heuristique ne garantit pas la fiabilité future.",
    reason: "Historique de " + usable + " transactions exploitables examiné : aucun signal suspect détecté dans cet échantillon. Ce n'est pas une garantie."
  };
  const missing = [];
  if (signals.length && usable < 3) missing.push("signal(s) observé(s) (" + signals.join(" ; ") + "), mais moins de 3 transactions exploitables : preuve insuffisante pour conclure SUSPECT");
  if (usable < 5) missing.push(usable + " transaction(s) exploitable(s), 5 nécessaires pour conclure");
  if (failed) missing.push(failed + " transaction(s) échouée(s)");
  if (unavailable) missing.push(unavailable + " transaction(s) non récupérée(s) : historique incomplet");
  if (tokenOut >= 2 && tokenSales < 2) missing.push(tokenOut + " sorties du token observées, mais ventes/swap non confirmés : des transferts simples ne suffisent pas à conclure SUSPECT");
  else if (tokenOut === 1 && tokenSales === 0) missing.push("une sortie du token observée ; transfert ou vente non distingué, contexte insuffisant");
  if (abnormalSolOut) missing.push("sortie SOL importante isolée : signal à vérifier, insuffisant seul pour conclure SUSPECT ou FIABLE");
  if (repeatedTransfers) missing.push("transferts sortants répétés vers la même adresse, contrepartie non qualifiée : signal à vérifier mais insuffisant seul pour conclure SUSPECT");
  return {
    status: "INDÉTERMINÉ",
    reliabilityScore: 50,
    confidencePct,
    scoreMeaning: "50/100 est une valeur neutre faute de preuves suffisantes ; ce n'est pas une validation du wallet.",
    reason: "Données insuffisantes ou ambiguës : " + (missing.join(" ; ") || "historique incomplet") + "."
  };
}

export function walletHistoryAddresses(prepared = []) {
  return [...new Set(prepared
    .filter(x => !x.technical)
    .flatMap(x => [
      x.walletAddress || x.address,
      x.holderAccount || (x.tokenAccount ? x.address : null),
      ...(Array.isArray(x.holderAccounts) ? x.holderAccounts : []),
      x.tokenAccountAddress
    ])
    .filter(Boolean))];
}

export function mergeWalletSignatures(wallet, signatureMap) {
  const ownerAddress = wallet.walletAddress || wallet.address;
  const tokenAccountAddresses = [...new Set([
    wallet.holderAccount,
    ...(Array.isArray(wallet.holderAccounts) ? wallet.holderAccounts : []),
    wallet.tokenAccountAddress,
    wallet.tokenAccount ? wallet.address : null
  ].filter(Boolean))];
  const merged = [
    ...(signatureMap.get(ownerAddress) || []),
    ...tokenAccountAddresses.filter(address => address !== ownerAddress)
      .flatMap(address => signatureMap.get(address) || [])
  ];
  return [...new Map(merged.filter(x => x?.signature).map(x => [x.signature, x])).values()]
    .sort((a, b) => (Number(b.blockTime) || 0) - (Number(a.blockTime) || 0));
}

export function repeatedSuspectOutgoingLinks(transfers, statusByAddress, usableTransactions = 0) {
  if (usableTransactions < 3) return [];
  const signaturesByAddress = new Map();
  let anonymousId = 0;
  for (const transfer of transfers || []) {
    if (transfer?.direction !== "SORTANT") continue;
    const address = transfer.counterparty;
    if (!address || statusByAddress.get(address) !== "SUSPECT") continue;
    if (!signaturesByAddress.has(address)) signaturesByAddress.set(address, new Set());
    signaturesByAddress.get(address).add(transfer.signature || "anonymous-" + (++anonymousId));
  }
  return [...signaturesByAddress.entries()]
    .filter(([, signatures]) => signatures.size >= 2)
    .map(([address]) => address);
}

const DEX_PROGRAM_IDS = new Set([
  "JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4",
  "675kPX9MHTjS2zt1qfr1NYHuzeLXfQM9H24wFSUt1Mp8",
  "CAMMCzo5YL8w4VFF8KVHrK22GGUsp5VTaW7grrKgrWqK",
  "CPMMoo8L3F4NbTegBCKVNunggL7H1ZpdTHKxQB5qKP1C",
  "whirLbMiicVdio4qvUfM5KAg6Ct8VwpYzGff3uctyCc",
  "9W959DqEETiGZocYWCQPaJ6sBmUzgfxXfqGeTEdp3aQP",
  "LBUZKhRxPF3XUpBCjp4YzTKgLccjZhTSDM9YuVaPwxo",
  "Eo7WjKq67rjJQSZxS6z3YkapzY3eMj6Xy8X5EQVn5UaB",
  "cpamdpZCGKUy5JxQXB4dcpGPiikHawvSWAd6mEn1sGG",
  "6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P",
  "pAMMBay6oceH9fJKBRHGP5D4bD4sWpmSwMn52FMfXEA",
  "PhoeNiXZ8ByJGLkxNfZRnkUfjvmuYqLR89jjFHGqdXY",
  "2wT8Yq49kHgDzXuPxZSaeLaH1qbmGXtEyPy64bL7aD3c",
  "opnb2LAfJYbRMAHHvqjCwQxanZn7ReEHp1k81EohpZb",
  "LanMV9sAd7wArD4vJFi2qDdfnVhFxYSUg6eADduJ3uj",
  "dbcij3LWUppWqq96dh6gJWwBifmcGfLSB5D4DuSMaqN",
  "EewxydAPCCVuNEyrVN68PuSYdQ7wKn27V9Gjeoi8dy3S"
]);

export function transactionTokenFlow(tx, mint, walletAddress) {
  if (!tx?.meta || !mint || !walletAddress) return { in: false, out: false, swap: false, dexInteraction: false };
  const keys = (tx.transaction?.message?.accountKeys || []).map(k => typeof k === "string" ? k : k.pubkey);
  const balances = [...(tx.meta.preTokenBalances || []), ...(tx.meta.postTokenBalances || [])];
  const ownerByAccount = new Map();
  const mintByAccount = new Map();
  for (const balance of balances) {
    const account = keys[balance.accountIndex];
    if (!account) continue;
    if (balance.owner) ownerByAccount.set(account, String(balance.owner));
    if (balance.mint) mintByAccount.set(account, String(balance.mint));
  }
  const amount = balance => Number(balance?.uiTokenAmount?.uiAmountString ?? balance?.uiTokenAmount?.uiAmount ?? 0) || 0;
  let before = 0, after = 0;
  const otherBefore = new Map(), otherAfter = new Map();
  for (const balance of tx.meta.preTokenBalances || []) {
    const account = keys[balance.accountIndex];
    const owner = balance.owner || ownerByAccount.get(account);
    if (balance.mint === mint && owner === walletAddress) before += amount(balance);
    else if (balance.mint && balance.mint !== mint && owner === walletAddress) otherBefore.set(balance.mint, (otherBefore.get(balance.mint) || 0) + amount(balance));
  }
  for (const balance of tx.meta.postTokenBalances || []) {
    const account = keys[balance.accountIndex];
    const owner = balance.owner || ownerByAccount.get(account);
    if (balance.mint === mint && owner === walletAddress) after += amount(balance);
    else if (balance.mint && balance.mint !== mint && owner === walletAddress) otherAfter.set(balance.mint, (otherAfter.get(balance.mint) || 0) + amount(balance));
  }
  let out = after < before, incoming = after > before;
  const instructions = [
    ...(tx.transaction?.message?.instructions || []),
    ...((tx.meta.innerInstructions || []).flatMap(group => group.instructions || []))
  ];
  let dexInteraction = false;
  let explicitSwap = !!tx.events?.swap || !!tx.events?.tokenSwap;
  for (const instruction of instructions) {
    const info = instruction.parsed?.info;
    const type = String(instruction.parsed?.type || "").toLowerCase();
    const programId = String(instruction.programId || instruction.program || "");
    if (DEX_PROGRAM_IDS.has(programId)) dexInteraction = true;
    if (type.includes("swap") || type.includes("route") || type.includes("exactin") || type.includes("exactout")) explicitSwap = true;
    if (!info || !["transfer", "transferchecked", "transfer_checked"].includes(type)) continue;
    const source = String(info.source || "");
    const destination = String(info.destination || "");
    const authority = String(info.authority || "");
    const transferMint = String(info.mint || mintByAccount.get(source) || mintByAccount.get(destination) || "");
    if (transferMint !== mint) continue;
    const sourceOwner = ownerByAccount.get(source) || source;
    const destinationOwner = ownerByAccount.get(destination) || destination;
    if (sourceOwner === walletAddress || authority === walletAddress) out = true;
    if (destinationOwner === walletAddress) incoming = true;
  }
  const description = String(tx.description || "") + " " + String(tx.type || "");
  if (/\b(swap|route|exact.?in|exact.?out)\b/i.test(description)) explicitSwap = true;
  const otherTokenIn = [...otherAfter.entries()].some(([otherMint, value]) => value > (otherBefore.get(otherMint) || 0));
  const otherTokenOut = [...otherBefore.entries()].some(([otherMint, value]) => value > (otherAfter.get(otherMint) || 0));
  const walletIndex = keys.indexOf(walletAddress);
  const solDelta = walletIndex >= 0 ? ((tx.meta.postBalances?.[walletIndex] || 0) - (tx.meta.preBalances?.[walletIndex] || 0)) / 1e9 : 0;
  const pairedAssetFlow = (out && (otherTokenIn || solDelta > 0.0001)) || (incoming && (otherTokenOut || solDelta < -0.0001));
  const swap = explicitSwap || (dexInteraction && pairedAssetFlow);
  return { in: incoming, out, swap, dexInteraction, swapEvidence: explicitSwap ? "EXPLICIT" : (swap ? "DEX_ET_FLUX_ASSET" : null) };
}

export function walletHolderLimit(marketCapUsd = null) { const cap = Number(marketCapUsd); return Number.isFinite(cap) && marketCapUsd !== null && marketCapUsd !== "" && cap < 500_000 ? 10 : 20; }

export function walletIndicatorCoverage(wallets = [], marketCapUsd = null, rankingComplete = true) {
  const holders = (wallets || []).filter(w => w?.role === "DÉTENTEUR" && !w.technicalAccount);
  const evidenced = holders.filter(w => Number(w.historySampled || 0) >= 3);
  const highCap = Number(marketCapUsd) >= 2_000_000;
  const completeRanking = rankingComplete !== false;
  // Measure evidence against the configured Top 10 / Top 20 sample.
  // Below $2M, display the actual percentage without a pass/fail threshold.
  const targetHolders = walletHolderLimit(marketCapUsd);
  // For >= $2M tokens, at least 10 of the intended 20 holders must have
  // three usable transactions. Partial resolution must not inflate coverage.
  const pct = targetHolders ? Math.round(evidenced.length / targetHolders * 100) : 0;
  const actualPercent = holders.length ? Math.round(evidenced.length / holders.length * 100) : 0;
  return {
    holders: holders.length,
    targetHolders,
    holdersWithEvidence: evidenced.length,
    holdersWithoutEnoughHistory: holders.length - evidenced.length,
    percent: pct,
    actualPercent,
    targetPercent: highCap ? 50 : null,
    targetRequired: highCap ? 10 : null,
    rankingComplete: completeRanking,
    meetsTarget: highCap ? completeRanking && evidenced.length >= 10 : null,
    minimumTransactionsPerWallet: 3,
    marketCapUsd: Number.isFinite(Number(marketCapUsd)) ? Number(marketCapUsd) : null
  };
}


export function walletAlertRate(wallets = []) {
  const holders = (wallets || []).filter(w => w?.role === "DÉTENTEUR" && !w.technicalAccount);
  const suspect = holders.filter(w => w.status === "SUSPECT").length;
  const reliable = holders.filter(w => w.status === "FIABLE").length;
  const indeterminate = holders.length - suspect - reliable;
  const conclusive = suspect + reliable;
  return {
    holders: holders.length, suspect, reliable, indeterminate, conclusive,
    alertRatePct: conclusive ? Math.round(suspect / conclusive * 100) : null,
    alertSharePct: holders.length ? Math.round(suspect / holders.length * 100) : null,
    denominator: "SUSPECT + FIABLE; INDÉTERMINÉ exclu du taux, affiché séparément"
  };
}

export function aggregateHolderAccounts(holders = [], limit = 20) {
  const owners = new Map();
  for (const holder of holders || []) {
    if (!holder || holder.technical || holder.technicalAccount) continue;
    const owner = String(holder.owner || holder.address || "");
    if (!owner) continue;
    const accounts = [...new Set([
      holder.holderAccount,
      ...(Array.isArray(holder.holderAccounts) ? holder.holderAccounts : []),
      holder.owner && holder.address !== holder.owner ? holder.address : null
    ].filter(Boolean).map(String))];
    const current = owners.get(owner);
    if (current) {
      current.pct += Number(holder.pct) || 0;
      for (const ata of accounts) if (!current.holderAccounts.includes(ata)) current.holderAccounts.push(ata);
      if (!current.holderAccount && accounts[0]) current.holderAccount = accounts[0];
      current.classificationKnown = current.classificationKnown === true && holder.classificationKnown === true;
      current.role = current.classificationKnown ? "DÉTENTEUR" : "NON_RÉSOLU";
    } else {
      owners.set(owner, {
        ...holder, role: holder.classificationKnown === true ? "DÉTENTEUR" : "NON_RÉSOLU",
        address: owner, owner, pct: Number(holder.pct) || 0,
        holderAccount: accounts[0] || null, holderAccounts: accounts
      });
    }
  }
  return [...owners.values()].sort((a, b) => b.pct - a.pct).slice(0, Math.max(0, Number(limit) || 0));
}

export function normalizeHeliusHistoryRecord(record = {}) {
  // getTransactionsForAddress full mode nests the transaction signature.
  const raw = record?.meta && record?.transaction
    ? record
    : record?.transaction?.meta
      ? record.transaction
      : record?.rawTransaction || null;
  const signature = record?.signature
    || record?.transaction?.signatures?.[0]
    || record?.transaction?.transaction?.signatures?.[0]
    || raw?.transaction?.signatures?.[0]
    || raw?.signatures?.[0]
    || null;
  if (!signature) return null;
  return {
    signature: String(signature),
    blockTime: record?.blockTime ?? raw?.blockTime ?? null,
    err: record?.err ?? raw?.meta?.err ?? null,
    raw
  };
}

export function selectWalletEvidenceSample(signatures = [], transactionsBySignature = new Map(), sampleSize = 5, candidateLimit = 10) {
  const candidates = (signatures || []).slice(0, Math.max(0, Number(candidateLimit) || 0));
  const sample = [];
  for (const signature of candidates) {
    const tx = transactionsBySignature.get(signature.signature) || null;
    if (signature.err || tx?.meta) {
      sample.push({ signature, tx });
      if (sample.length >= sampleSize) break;
    }
  }
  const requested = Math.min(sampleSize, candidates.length);
  return { sample, requested, unavailable: Math.max(0, requested - sample.length) };
}
