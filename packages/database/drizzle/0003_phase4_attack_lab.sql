-- Additive Phase 4 Attack Laboratory Enum Extensions
ALTER TYPE "attack_outcome" ADD VALUE IF NOT EXISTS 'failed';
ALTER TYPE "attack_outcome" ADD VALUE IF NOT EXISTS 'cancelled';
