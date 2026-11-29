export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  /** Assistant only: a refusal, off-topic redirect or unverifiable figures (PO #55), shown neutrally. */
  refused?: boolean;
}
