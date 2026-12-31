/**
 * Ohmyfin Node.js SDK TypeScript Definitions
 * @see https://ohmyfin.ai
 */

declare class Ohmyfin {
  constructor(config: Ohmyfin.OhmyfinConfig);

  /** Screen a name against sanctions, watchlist and PEP lists */
  screen(params: Ohmyfin.ScreenParams): Promise<Ohmyfin.ScreenResult>;

  /** Track a SWIFT transaction */
  track(params: Ohmyfin.TrackParams): Promise<Ohmyfin.TrackResult>;

  /** Update/report transaction status */
  change(params: Ohmyfin.ChangeParams): Promise<{ message: string }>;

  /** Validate a transaction before sending */
  validate(params: Ohmyfin.ValidateParams): Promise<Ohmyfin.ValidateResult>;

  /** Get Standard Settlement Instructions */
  getSSI(params: Ohmyfin.SSIParams): Promise<Ohmyfin.SSIResult>;
}

declare namespace Ohmyfin {
  class OhmyfinError extends Error {
    statusCode: number;
    errors?: Record<string, string[]>;
    constructor(message: string, statusCode: number, errors?: Record<string, string[]>);
  }

  interface OhmyfinConfig {
    /** Your Ohmyfin API key (get one at https://ohmyfin.ai/profile/api) */
    apiKey: string;
    /** API base URL (default: https://ohmyfin.ai) */
    baseUrl?: string;
    /** Request timeout in milliseconds (default: 30000) */
    timeout?: number;
  }

  interface ScreenParams {
    /** The person or company to screen */
    name: string;
    /** How close a name must be, 0.6 to 0.95 (default: 0.8) */
    threshold?: number;
    /** How many matches to return, 1 to 100 (default: 50) */
    max_results?: number;
    /** Search only these lists, e.g. ['OFAC: SDN'] */
    include_lists?: string[];
    /** Leave these lists out (use one of the two) */
    exclude_lists?: string[];
    /** A company is an 'organization' */
    entity_type?: 'person' | 'organization' | 'vessel' | 'aircraft';
    /** Date of birth (YYYY-MM-DD) */
    date_of_birth?: string;
    /** Country in English, e.g. 'Germany' */
    nationality?: string;
    /** Address in one line, e.g. 'Dubai, United Arab Emirates' */
    address?: string;
    /** Company, passport or tax numbers */
    identifiers?: string[];
  }

  interface ScreenMatch {
    entity_id: string;
    name: string;
    list_name: string;
    list_source: string;
    /** What this list asks for: 'BLOCK', 'REVIEW', ... */
    action: string;
    action_label: string | null;
    match_score: number;
    entity_type: string | null;
    aliases: string[];
    programs: string[];
    dates_of_birth: string[];
    nationalities: string[];
    /** When the list's data was last updated (absent when no date is held) */
    list_last_update?: string;
    [field: string]: unknown;
  }

  interface ScreenResult {
    success: boolean;
    /** The name you screened */
    query: string;
    threshold: number;
    recommended_action: 'BLOCK' | 'REVIEW' | 'MONITOR' | 'INFORM' | 'CLEAR';
    total_matches: number;
    matches: ScreenMatch[];
    /** When, in UTC (ISO 8601) */
    screened_at: string;
    /** The record's number and fingerprint: https://ohmyfin.ai/sanctions/verify */
    report_id: string;
    report_hash: string;
    lists_searched: { count: number | null; total_available: number | null; full_coverage: boolean };
    /** How current the lists were */
    lists_as_of: { searched: number; oldest_update?: string; newest_update?: string; [field: string]: unknown };
    /** total_complete is false when the search stopped before the last listed party of this name: screen it again with more of the name */
    completeness?: { total_complete: boolean; complete_from: number | null; more_rows: boolean; note: string | null };
    /** When nothing matched: the main lists searched, by name and date */
    checked?: {
      searched_by: string;
      lists_count: number;
      main_lists?: Array<{ key: string; name: string; lists: number; last_update?: string }>;
      [field: string]: unknown;
    };
    /** On a paid plan: where the record is kept */
    stored_report?: { kept_for_years: number; verify: string; note: string; json?: string; pdf?: string; open_in_app?: string; [field: string]: unknown };
    [field: string]: unknown;
  }

  interface TrackParams {
    /** UETR (Universal End-to-End Transaction Reference) */
    uetr?: string;
    /** Transaction reference */
    ref?: string;
    /** Transaction amount */
    amount: number;
    /** Transaction date (YYYY-MM-DD) */
    date: string;
    /** Currency code (e.g., 'USD', 'EUR') */
    currency: string;
  }

  interface TrackResult {
    status: 'in progress' | 'success' | 'rejected' | 'on hold' | 'unknown' | 'future';
    lastupdate: string;
    details: Array<{
      id: number;
      bank: string;
      swift: string;
      status: string;
      reason: string;
      route: string;
    }>;
    limits: {
      daily: number;
      monthly: number;
      annual: number;
    };
  }

  interface ChangeParams {
    uetr?: string;
    ref?: string;
    amount: number;
    date: string;
    currency: string;
    status: 'in process' | 'success' | 'rejected' | 'on hold';
    role: 'originator' | 'beneficiary' | 'intermediary' | 'correspondent' | 'other';
    swift?: string;
    nextName?: string;
    nextSwift?: string;
    message?: string;
    details?: string;
  }

  interface ValidateParams {
    beneficiary_bic: string;
    currency: string;
    correspondent_bic?: string;
    correspondent_account?: string;
    beneficiary_iban?: string;
    beneficiary_owner?: string;
    beneficiary_country?: string;
    beneficiary_region?: string;
    sender_bic?: string;
    sender_correspondent_bic?: string;
  }

  interface ValidationStatus {
    status: 'ok' | 'invalid' | 'warning';
    recommendation?: string;
    details?: string;
    options?: string[];
  }

  interface ValidateResult {
    beneficiary_bic: ValidationStatus;
    correspondent_bic?: ValidationStatus;
    sender_bic?: ValidationStatus;
    sender_correspondent_bic?: ValidationStatus;
    beneficiary_iban?: ValidationStatus;
    beneficiary_address?: ValidationStatus;
    avg_business_days: number;
    available_correspondents?: Array<{
      corresBIC: string;
      is_preferred?: boolean;
    }>;
  }

  interface SSIParams {
    swift: string;
    currency: string;
  }

  interface SSIResult {
    correspondents: Array<{
      id: number;
      bank: string;
      swift: string;
      currency: string;
      account: string;
      is_preferred: boolean;
    }>;
    currencies: string[];
    limits: {
      daily: number;
      monthly: number;
      annual: number;
    };
  }
}

export = Ohmyfin;
