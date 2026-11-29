export interface CandidateCardData {
  id: string;
  status: string;
  address: string;
  neighborhood: string | null;
  monthlyRent: number | null;
  roomCount: number | null;
  sqm: number | null;
  imageUrl: string | null;
  listingUrl: string | null;
  landlordName: string | null;
  viewingAt: string | null;
  viewingConfirmed: boolean;
  openTasks: number;
  pendingProposals: number;
  lastSummary: string | null;
  messageCount: number;
  lastMessageAt: string | null;
  updatedAt: string;
}
