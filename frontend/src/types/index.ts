export type UserRole =
  | "SUPER_ADMINISTRATOR"
  | "SECURITY_ADMINISTRATOR"
  | "STAFF"
  | "AUDITOR";

export interface User {
  id: number;
  full_name: string;
  username: string;
  department: string;
  role: UserRole;
  clearance_level: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface AuthResponse {
  user: User;
  csrf_token: string;
  access_token: string;
  expires_at: string;
  message: string;
}

export interface DocumentListItem {
  id: number;
  title: string;
  description: string;
  classification_level: number;
  classification_name: string;
  owner_id: number;
  owner_name: string;
  status: "ACTIVE" | "DRAFT" | "ARCHIVED";
  created_at: string;
  updated_at: string;
}

export interface DocumentDetail extends DocumentListItem {
  content: string;
  mac_decision: "ALLOW" | "DENY";
  policy_version: string;
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  page_size: number;
}

export interface MACEvaluateResponse {
  decision: "ALLOW" | "DENY";
  allowed: boolean;
  action: "READ" | "WRITE";
  rule_evaluated: string;
  reason: string;
  subject_id: number;
  subject_username: string;
  subject_full_name: string;
  subject_clearance: number;
  object_id: number;
  object_title: string;
  object_classification: number;
  policy_version: string;
  timestamp: string;
  audit_id: number | null;
}

export interface MACSimulatorOptions {
  users: Array<{
    id: number;
    full_name: string;
    username: string;
    clearance_level: number;
    is_active: boolean;
  }>;
  documents: Array<{
    id: number;
    title: string;
    classification_level: number;
  }>;
}

export interface AccessRequestItem {
  id: number;
  requester_id: number;
  requester_name: string;
  requester_username: string;
  requester_clearance: number;
  document_id: number;
  document_title: string;
  document_classification: number;
  requested_action: "READ" | "WRITE";
  reason: string;
  status: "KUTILMOQDA" | "TASDIQLANGAN" | "RAD ETILGAN";
  reviewed_by: number | null;
  reviewer_name: string | null;
  review_note: string | null;
  reviewed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface AuditLogItem {
  id: number;
  timestamp: string;
  actor_id: number | null;
  actor_username: string | null;
  action: string;
  resource_type: string;
  resource_id: string | null;
  decision: "ALLOW" | "DENY" | "INFO";
  reason: string;
  policy_version: string;
  request_id: string;
  ip_address: string | null;
}

export interface ClassificationStat {
  level: number;
  code: string;
  name: string;
  description: string;
  badge_color: string;
  is_educational: boolean;
  document_count: number;
  eligible_user_count: number;
  updated_at: string;
}

export interface AnalyticsOverview {
  total_users: number;
  active_users: number;
  total_documents: number;
  pending_requests: number;
  allowed_actions: number;
  denied_actions: number;
  documents_by_classification: Array<{
    level: number;
    name: string;
    code: string;
    color: string;
    count: number;
  }>;
  recent_events: AuditLogItem[];
  activity_by_user: Array<{
    username: string;
    allow: number;
    deny: number;
  }>;
}

export interface AccessTrendsResponse {
  days: number;
  series: Array<{
    date: string;
    allow: number;
    deny: number;
  }>;
}

export interface SystemSettings {
  app_name: string;
  tagline: string;
  session_timeout_minutes: number;
  audit_retention_days: number;
  max_login_attempts: number;
  login_window_minutes: number;
  educational_banner: string;
  active_policy_version: string;
  active_policy_name: string;
  active_policy_description: string;
  database_engine: string;
  environment: string;
  updated_at: string;
}
