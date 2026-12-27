export const SOLO_COMMISSION_PERCENT = 20;
export const SOLO_POOL_PERCENT = 80;
export const SOLO_RANK_WEIGHTS = [19, 10, 5, 2, 2, 2, 2, 2, 2, 2];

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

export function calculateSoloPayouts(collectionAmount, playerCount = 10) {
  const numeric = Number(collectionAmount);
  const collection = Number.isFinite(numeric) && numeric > 0 ? numeric : 0;
  const count = Math.max(0, Math.floor(Number(playerCount) || 0));
  const usedCount = Math.min(SOLO_RANK_WEIGHTS.length, count);
  const usedWeights = SOLO_RANK_WEIGHTS.slice(0, usedCount);
  const totalWeight = usedWeights.reduce((sum, w) => sum + w, 0);
  const pool =
    collection > 0 && usedCount > 0
      ? Math.floor((collection * SOLO_POOL_PERCENT) / 100)
      : 0;

  const prizes = usedWeights.map((weight, index) => ({
    rank: index + 1,
    weight,
    prize: totalWeight > 0 ? Math.floor((pool * weight) / totalWeight) : 0,
  }));

  const sumPrizes = prizes.reduce((sum, item) => sum + item.prize, 0);
  const commission = Math.round((collection - sumPrizes) * 100) / 100;

  return {
    playerCount: count,
    usedCount,
    totalWeight,
    collection,
    pool,
    prizes,
    sumPrizes,
    commission,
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
