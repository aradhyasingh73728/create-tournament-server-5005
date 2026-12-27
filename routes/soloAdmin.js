import express from "express";
import { requireAdmin } from "../middleware/requireAdmin.js";

function parseRank(value) {
  if (
    value === null ||
    value === undefined ||
    value === "" ||
    typeof value === "boolean"
  ) {
    return NaN;
  }
  return Number(value);
}

export function createSoloRouter(supabase, options = {}) {
  const router = express.Router();
  const clearPublicCache =
    typeof options.clearPublicCache === "function"
      ? options.clearPublicCache
      : () => {};

  // List sessions for a tournament (protected)
  router.get(
    "/api/admin/tournaments/:id/sessions",
    requireAdmin,
    async (req, res) => {
      try {
        const tournamentId = String(req.params.id || "").trim();
        if (!tournamentId) {
          return res.status(400).json({
            success: false,
            error: "Tournament ID is required.",
          });
        }

        const { data: sessions, error } = await supabase
          .from("match_sessions")
          .select("*")
          .eq("tournament_id", tournamentId)
          .order("starts_at", { ascending: false });

        if (error) throw error;
        return res.json({ success: true, sessions: sessions || [] });
      } catch (err) {
        return res.status(500).json({
          success: false,
          error: err?.message || "Failed to load match sessions.",
        });
      }
    }
  );

  // Manual single-rank payout — strictly ignores any frontend prize/amount/commission fields (protected)
  router.post(
    "/api/admin/solo/sessions/pay-rank",
    requireAdmin,
    async (req, res) => {
      try {
        const tournamentId = String(req.body?.tournament_id || "").trim();
        const matchKey = String(req.body?.match_key || "").trim();
        const rank = parseRank(req.body?.rank);
        const joinId = String(req.body?.join_id ?? "").trim();

        if (
          !tournamentId ||
          !matchKey ||
          !Number.isInteger(rank) ||
          rank < 1 ||
          rank > 10 ||
          !joinId
        ) {
          return res.status(400).json({
            success: false,
            error:
              "tournament_id, match_key, rank (1-10), and join_id are required.",
          });
        }

        const adminId = String(req.admin?.id || "admin");

        const { data, error } = await supabase.rpc("solo_pay_single_rank", {
          p_tournament_id: tournamentId,
          p_match_key: matchKey,
          p_rank: rank,
          p_join_id: joinId,
          p_admin_id: adminId,
        });

        if (error) throw error;
        clearPublicCache();
        return res.json({ success: true, ...(data && typeof data === "object" ? data : {}) });
      } catch (err) {
        return res.status(400).json({
          success: false,
          error: err?.message || "Failed to pay selected rank.",
        });
      }
    }
  );

  // Atomic Pay All Selected — all-or-nothing transaction; ignores frontend amounts (protected)
  router.post(
    "/api/admin/solo/sessions/pay-all",
    requireAdmin,
    async (req, res) => {
      try {
        const tournamentId = String(req.body?.tournament_id || "").trim();
        const matchKey = String(req.body?.match_key || "").trim();
        const rawAssignments = Array.isArray(req.body?.assignments)
          ? req.body.assignments
          : [];

        if (!tournamentId || !matchKey || rawAssignments.length === 0) {
          return res.status(400).json({
            success: false,
            error:
              "tournament_id, match_key, and non-empty assignments are required.",
          });
        }

        const seenRanks = new Set();
        const seenJoins = new Set();
        const sanitized = [];

        for (const item of rawAssignments) {
          const rank = parseRank(item?.rank);
          const joinId = String(item?.join_id ?? "").trim();

          if (!Number.isInteger(rank) || rank < 1 || rank > 10 || !joinId) {
            return res.status(400).json({
              success: false,
              error:
                "Each assignment must include a valid rank (1-10) and join_id.",
            });
          }

          if (seenRanks.has(rank)) {
            return res.status(400).json({
              success: false,
              error: `Duplicate rank #${rank} in assignments.`,
            });
          }

          if (seenJoins.has(joinId)) {
            return res.status(400).json({
              success: false,
              error: "Each player can only receive one rank prize per session.",
            });
          }

          seenRanks.add(rank);
          seenJoins.add(joinId);
          // Explicitly drop any amount/prize/commission sent by client
          sanitized.push({ rank, join_id: joinId });
        }

        const adminId = String(req.admin?.id || "admin");

        const { data, error } = await supabase.rpc("solo_pay_all_selected", {
          p_tournament_id: tournamentId,
          p_match_key: matchKey,
          p_assignments: sanitized,
          p_admin_id: adminId,
        });

        if (error) throw error;
        clearPublicCache();
        return res.json({ success: true, ...(data && typeof data === "object" ? data : {}) });
      } catch (err) {
        return res.status(400).json({
          success: false,
          error:
            err?.message || "Atomic payout failed — no players were paid.",
        });
      }
    }
  );

  // Manual Cancel & Refund — blocked after any prize has been paid (protected)
  router.post(
    "/api/admin/solo/sessions/cancel-refund",
    requireAdmin,
    async (req, res) => {
      try {
        const tournamentId = String(req.body?.tournament_id || "").trim();
        const matchKey = String(req.body?.match_key || "").trim();

        if (!tournamentId || !matchKey) {
          return res.status(400).json({
            success: false,
            error: "tournament_id and match_key are required.",
          });
        }

        const adminId = String(req.admin?.id || "admin");

        const { data, error } = await supabase.rpc(
          "solo_manual_cancel_refund",
          {
            p_tournament_id: tournamentId,
            p_match_key: matchKey,
            p_admin_id: adminId,
          }
        );

        if (error) throw error;
        clearPublicCache();
        return res.json({ success: true, ...(data && typeof data === "object" ? data : {}) });
      } catch (err) {
        return res.status(400).json({
          success: false,
          error: err?.message || "Failed to cancel and refund session.",
        });
      }
    }
  );

  return router;
}
