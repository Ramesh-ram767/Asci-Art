export type SubscriptionPlanId = 'free' | 'starter' | 'pro' | 'premium';

export interface SubscriptionPlanRecord {
  id: SubscriptionPlanId;
  name: string;
  priceInr: number;
  monthlyImageLimit: number;
  allowReferenceEditing: boolean;
  allowAllStyles: boolean;
  priorityAccess: boolean;
  features: string[];
  sortOrder: number;
}

export interface UserSubscriptionSummary {
  planId: SubscriptionPlanId;
  planName: string;
  priceInr: number;
  monthlyImageLimit: number;
  imagesGenerated: number;
  imagesRemaining: number;
  allowReferenceEditing: boolean;
  allowAllStyles: boolean;
  subscriptionStatus: string;
  startsAt: string | null;
  expiresAt: string | null;
  cancelledAt: string | null;
  periodYm: string;
}

export interface PaymentTransactionRecord {
  id: string;
  planId: SubscriptionPlanId;
  merchantOrderId: string;
  phonepeOrderId: string | null;
  phonepeTransactionId: string | null;
  amountInr: number;
  currency: string;
  status: string;
  isMock: boolean;
  verifiedAt: string | null;
  createdAt: string;
}

export const DEFAULT_SUBSCRIPTION_PLANS: SubscriptionPlanRecord[] = [
  {
    id: 'free',
    name: 'FREE PLAN',
    priceInr: 0,
    monthlyImageLimit: 3,
    allowReferenceEditing: false,
    allowAllStyles: false,
    priorityAccess: false,
    features: [
      '3 image generations per month',
      'Basic AI image generation',
      'Standard image download',
    ],
    sortOrder: 1,
  },
  {
    id: 'starter',
    name: 'STARTER PLAN',
    priceInr: 99,
    monthlyImageLimit: 30,
    allowReferenceEditing: true,
    allowAllStyles: true,
    priorityAccess: false,
    features: [
      '30 image generations per month',
      'AI image generation',
      'Reference image editing',
    ],
    sortOrder: 2,
  },
  {
    id: 'pro',
    name: 'PRO PLAN',
    priceInr: 199,
    monthlyImageLimit: 100,
    allowReferenceEditing: true,
    allowAllStyles: true,
    priorityAccess: true,
    features: [
      '100 image generations per month',
      'Advanced image generation',
      'Reference image editing',
      'Priority access where available',
    ],
    sortOrder: 3,
  },
  {
    id: 'premium',
    name: 'PREMIUM PLAN',
    priceInr: 399,
    monthlyImageLimit: 250,
    allowReferenceEditing: true,
    allowAllStyles: true,
    priorityAccess: true,
    features: [
      '250 image generations per month',
      'All available painting styles',
      'Reference image editing',
      'Higher usage allowance',
    ],
    sortOrder: 4,
  },
];
