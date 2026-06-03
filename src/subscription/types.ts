export type SubscriptionTier = "free" | "premium";

export interface SubscriptionState {
  tier: SubscriptionTier;
  expiresAt: number | null;
  stripeCustomerId: string | null;
}
