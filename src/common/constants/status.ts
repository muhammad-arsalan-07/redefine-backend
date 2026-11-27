export enum ApplicationStatus {
  Pending = 'pending',
  Contacted = 'contacted',
  Approved = 'approved',
  Rejected = 'rejected',
}

export enum ContactMessageStatus {
  New = 'new',
  Handled = 'handled',
}

export const APPLICATION_STATUSES = Object.values(ApplicationStatus);
export const CONTACT_MESSAGE_STATUSES = Object.values(ContactMessageStatus);
