export const SOLO_COMMISSION_PERCENT = 20;
export const SOLO_RANK_SHARES = [200, 100, 50, 7, 7, 7, 7, 7, 7, 7];
export const SOLO_RANK_WEIGHTS = SOLO_RANK_SHARES;
export const SOLO_SHARE_BASE = 600;

export function isSoloDynamicMode(tournament) {
  if (!tournament || typeof tournament !== "object") return false;
  const { mode, game_mode, type, match_type } = tournament;
  const modeVal = String(mode ?? game_mode ?? "").trim().toLowerCase();
  const typeVal = String(type ?? match_type ?? "Classic").trim().toLowerCase();
  return modeVal === "solo" && !typeVal.includes("tdm");
}

export function buildMatchKey(tournamentId, date, time) {
  const idPart = String(tournamentId ?? "").trim();
  const datePart = String(date ?? "").trim().slice(0, 10);
  const timeMatch = String(time ?? "00:00").trim().match(/^(\d{1,2}):(\d{2})/);
  const timePart = timeMatch
    ? `${timeMatch[1].padStart(2, "0")}:${timeMatch[2]}`
    : String(time ?? "00:00").trim().slice(0, 5);
  return `${idPart}|${datePart}|${timePart}`;
}

export function getSoloRankPoints(totalPoints, playerCount, rank) {
  const numericTotal = Number(totalPoints);
  const total =
    Number.isFinite(numericTotal) && numericTotal > 0 ? numericTotal : 0;
  const numericRank = Number(rank);

  if (
    !Number.isInteger(numericRank) ||
    numericRank < 1 ||
    numericRank > SOLO_RANK_SHARES.length
  ) {
    return 0;
  }

  const usedCount = Math.min(
    SOLO_RANK_SHARES.length,
    Math.max(0, Math.floor(Number(playerCount) || 0))
  );

  if (numericRank > usedCount || total <= 0) {
    return 0;
  }

  return Math.floor(
    (total * SOLO_RANK_SHARES[numericRank - 1]) / SOLO_SHARE_BASE
  );
}

export function calculateSoloRewardPoints(totalPoints, playerCount = 10) {
  const numericTotal = Number(totalPoints);
  const total =
    Number.isFinite(numericTotal) && numericTotal > 0 ? numericTotal : 0;
  const count = Math.max(0, Math.floor(Number(playerCount) || 0));
  const usedCount = Math.min(SOLO_RANK_SHARES.length, count);

  if (usedCount <= 0 || total <= 0) {
    return {
      playerCount: count,
      usedCount,
      shareBase: SOLO_SHARE_BASE,
      totalPoints: total,
      used: [],
      rewards: [],
      sumPoints: 0,
      remaining: total,
    };
  }

  const used = SOLO_RANK_SHARES.slice(0, usedCount);

  const rewards = used.map((share, index) => ({
    rank: index + 1,
    share,
    points: Math.floor((total * share) / SOLO_SHARE_BASE),
  }));

  const sumPoints = rewards.reduce((sum, item) => sum + item.points, 0);
  const remaining = Math.round((total - sumPoints) * 100) / 100;

  return {
    playerCount: count,
    usedCount,
    shareBase: SOLO_SHARE_BASE,
    totalPoints: total,
    used,
    rewards,
    sumPoints,
    remaining,
  };
}

export function calculateSoloPayouts(totalPoints, playerCount = 10) {
  const result = calculateSoloRewardPoints(totalPoints, playerCount);
  const prizes = result.rewards.map((item) => ({
    rank: item.rank,
    weight: item.share,
    prize: item.points,
  }));

  return {
    playerCount: result.playerCount,
    usedCount: result.usedCount,
    totalWeight: SOLO_SHARE_BASE,
    collection: result.totalPoints,
    pool: result.totalPoints,
    prizes,
    sumPrizes: result.sumPoints,
    commission: result.remaining,
  };
}

export function validateSoloTournamentInput(body) {
  const rawEntryFee = body?.entryFee ?? body?.entry_fee;
  const rawTotalSlots = body?.totalSlots ?? body?.total_slots ?? body?.slots;

  const entryFee =
    rawEntryFee === "" || rawEntryFee === null || rawEntryFee === undefined || typeof rawEntryFee === "boolean"
      ? NaN
      : Number(rawEntryFee);

  const totalSlots =
    rawTotalSlots === "" || rawTotalSlots === null || rawTotalSlots === undefined || typeof rawTotalSlots === "boolean"
      ? NaN
      : Number(rawTotalSlots);

  if (!Number.isFinite(entryFee) || entryFee <= 0) {
    return {
      ok: false,
      error: "Entry fee must be greater than 0 for Solo tournaments.",
    };
  }

  if (!Number.isInteger(totalSlots) || totalSlots < 1) {
    return {
      ok: false,
      error: "Total slots must be a whole number of at least 1.",
    };
  }

  return {
    ok: true,
    normalized: {
      entry_fee: entryFee,
      total_slots: totalSlots,
      per_kill: 0,
      prize_pool: 0,
      commission_percent: SOLO_COMMISSION_PERCENT,
      payout_model: "solo_rank_10",
    },
  };
}
