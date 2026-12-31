/**
 * Ohmyfin Node.js SDK
 * Official SDK for Ohmyfin API - sanctions screening, payment checks and tracking
 *
 * @see https://ohmyfin.ai/docs/api for documentation, https://ohmyfin.ai/profile/api for API keys
 * @license MIT
 */

const https = require('https');
const http = require('http');

const SCREEN_ARGUMENTS = [
  'name', 'threshold', 'max_results', 'include_lists', 'exclude_lists',
  'entity_type', 'date_of_birth', 'nationality', 'address', 'identifiers'
];

class OhmyfinError extends Error {
  constructor(message, statusCode, errors) {
    super(message);
    this.name = 'OhmyfinError';
    this.statusCode = statusCode;
    this.errors = errors;
  }
}

class Ohmyfin {
  /**
   * Create an Ohmyfin client
   * @param {Object} config - Configuration options
   * @param {string} config.apiKey - Your Ohmyfin API key (get one at https://ohmyfin.ai/profile/api)
   * @param {string} [config.baseUrl='https://ohmyfin.ai'] - API base URL
   * @param {number} [config.timeout=30000] - Request timeout in milliseconds
   */
  constructor(config) {
    if (!config || !config.apiKey) {
      throw new Error('API key is required. Get your API key at https://ohmyfin.ai/profile/api');
    }

    this.apiKey = config.apiKey;
    this.baseUrl = config.baseUrl || 'https://ohmyfin.ai';
    this.timeout = config.timeout || 30000;
  }

  /**
   * Make an API request
   * @private
   */
  _request(method, path, data = null) {
    return new Promise((resolve, reject) => {
      const url = new URL(path, this.baseUrl);
      const isHttps = url.protocol === 'https:';
      const lib = isHttps ? https : http;

      const options = {
        hostname: url.hostname,
        port: url.port || (isHttps ? 443 : 80),
        path: url.pathname + url.search,
        method: method,
        headers: {
          'KEY': this.apiKey,
          'Content-Type': 'application/json',
          'Accept': 'application/json',
          'User-Agent': 'ohmyfin-node/1.1.0'
        },
        timeout: this.timeout
      };

      const req = lib.request(options, (res) => {
        let body = '';
        res.on('data', chunk => body += chunk);
        res.on('end', () => {
          try {
            const json = JSON.parse(body);
            if (res.statusCode >= 400) {
              // A wrong argument is answered in `errors`, by argument: { threshold: ['...'] }
              const words = json.errors && typeof json.errors === 'object' ? Object.values(json.errors).flat() : [json.errors];
              reject(new OhmyfinError(
                json.message || json.error || words.join(' ') || 'API request failed',
                res.statusCode,
                json.errors
              ));
            } else {
              resolve(json);
            }
          } catch (e) {
            reject(new OhmyfinError('Invalid JSON response', res.statusCode));
          }
        });
      });

      req.on('error', reject);
      req.on('timeout', () => {
        req.destroy();
        reject(new OhmyfinError('Request timeout', 408));
      });

      // The body goes with end(), which sends its Content-Length: a server that reads by length sees no chunked body
      req.end(data ? JSON.stringify(data) : undefined);
    });
  }

  /**
   * Screen a name against sanctions, watchlist and PEP lists
   *
   * @param {Object} params - Screening parameters
   * @param {string} params.name - The person or company to screen
   * @param {number} [params.threshold=0.8] - How close a name must be, 0.6 to 0.95
   * @param {number} [params.max_results=50] - How many matches to return, 1 to 100
   * @param {string[]} [params.include_lists] - Search only these lists, e.g. ['OFAC: SDN']
   * @param {string[]} [params.exclude_lists] - Leave these lists out (use one of the two)
   * @param {string} [params.entity_type] - 'person', 'organization' (a company), 'vessel' or 'aircraft'
   * @param {string} [params.date_of_birth] - Date of birth (YYYY-MM-DD)
   * @param {string} [params.nationality] - Country in English, e.g. 'Germany'
   * @param {string} [params.address] - Address in one line, e.g. 'Dubai, United Arab Emirates'
   * @param {string[]} [params.identifiers] - Company, passport or tax numbers
   * @returns {Promise<Object>} The answer and its record: recommended_action, matches, lists_as_of, report_id
   * @throws {OhmyfinError} If there is no answer: the call was refused, did not finish or did not connect
   *
   * @example
   * const result = await client.screen({ name: 'Example Trading FZE' });
   * console.log(result.recommended_action, result.report_id);
   */
  async screen(params) {
    if (!params || !params.name) {
      throw new Error('name is required');
    }
    const unknown = Object.keys(params).find(key => !SCREEN_ARGUMENTS.includes(key));
    if (unknown !== undefined) {
      throw new Error(`screen() got an unexpected argument '${unknown}'. It takes ${SCREEN_ARGUMENTS.join(', ')}`);
    }
    try {
      return await this._request('POST', '/api/v5/sanctions/screen', params);
    } catch (error) {
      throw error instanceof OhmyfinError ? error : new OhmyfinError(`Request failed: ${error.message}`, 0);
    }
  }

  /**
   * Track a SWIFT transaction
   *
   * @param {Object} params - Tracking parameters
   * @param {string} [params.uetr] - UETR (Universal End-to-End Transaction Reference)
   * @param {string} [params.ref] - Transaction reference (required if uetr not provided)
   * @param {number} params.amount - Transaction amount
   * @param {string} params.date - Transaction date (YYYY-MM-DD format)
   * @param {string} params.currency - Currency code (e.g., 'USD', 'EUR')
   * @returns {Promise<Object>} Transaction tracking result
   *
   * @example
   * const result = await client.track({
   *   uetr: '97ed4827-7b6f-4491-a06f-b548d5a7512d',
   *   amount: 10000,
   *   date: '2024-01-15',
   *   currency: 'USD'
   * });
   */
  async track(params) {
    if (!params.uetr && !params.ref) {
      throw new Error('Either uetr or ref is required');
    }
    if (!params.amount || !params.date || !params.currency) {
      throw new Error('amount, date, and currency are required');
    }
    return this._request('POST', '/api/track', params);
  }

  /**
   * Update/report transaction status (for financial institutions)
   *
   * @param {Object} params - Transaction update parameters
   * @param {string} [params.uetr] - UETR
   * @param {string} [params.ref] - Transaction reference
   * @param {number} params.amount - Transaction amount
   * @param {string} params.date - Transaction date (YYYY-MM-DD)
   * @param {string} params.currency - Currency code
   * @param {string} params.status - Status: 'in process', 'success', 'rejected', 'on hold'
   * @param {string} params.role - Role: 'originator', 'beneficiary', 'intermediary', 'correspondent', 'other'
   * @param {string} [params.swift] - Your SWIFT/BIC code
   * @param {string} [params.nextName] - Next bank name in chain
   * @param {string} [params.nextSwift] - Next bank SWIFT code
   * @param {string} [params.message] - Additional message
   * @param {string} [params.details] - Additional details
   * @returns {Promise<Object>} Update confirmation
   *
   * @example
   * await client.change({
   *   uetr: '97ed4827-7b6f-4491-a06f-b548d5a7512d',
   *   amount: 10000,
   *   date: '2024-01-15',
   *   currency: 'USD',
   *   status: 'success',
   *   role: 'correspondent'
   * });
   */
  async change(params) {
    if (!params.uetr && !params.ref) {
      throw new Error('Either uetr or ref is required');
    }
    if (!params.status || !params.role) {
      throw new Error('status and role are required');
    }
    return this._request('POST', '/api/change', params);
  }

  /**
   * Validate a transaction before sending
   *
   * @param {Object} params - Validation parameters
   * @param {string} params.beneficiary_bic - Beneficiary bank SWIFT/BIC
   * @param {string} params.currency - Currency code
   * @param {string} [params.correspondent_bic] - Correspondent bank BIC
   * @param {string} [params.correspondent_account] - Correspondent account
   * @param {string} [params.beneficiary_iban] - Beneficiary IBAN
   * @param {string} [params.beneficiary_owner] - Beneficiary name
   * @param {string} [params.beneficiary_country] - Beneficiary country
   * @param {string} [params.beneficiary_region] - Beneficiary region
   * @param {string} [params.sender_bic] - Sender bank BIC
   * @param {string} [params.sender_correspondent_bic] - Sender correspondent BIC
   * @returns {Promise<Object>} Validation result with status for each field
   *
   * @example
   * const result = await client.validate({
   *   beneficiary_bic: 'DEUTDEFF',
   *   currency: 'EUR',
   *   beneficiary_iban: 'DE89370400440532013000'
   * });
   */
  async validate(params) {
    if (!params.beneficiary_bic || !params.currency) {
      throw new Error('beneficiary_bic and currency are required');
    }
    return this._request('POST', '/api/validate', params);
  }

  /**
   * Get Standard Settlement Instructions (SSI) for a bank
   *
   * @param {Object} params - SSI query parameters
   * @param {string} params.swift - Bank SWIFT/BIC code
   * @param {string} params.currency - Currency code
   * @returns {Promise<Object>} SSI data with correspondent banks
   *
   * @example
   * const ssi = await client.getSSI({
   *   swift: 'DEUTDEFF',
   *   currency: 'EUR'
   * });
   * console.log(ssi.correspondents);
   */
  async getSSI(params) {
    if (!params.swift || !params.currency) {
      throw new Error('swift and currency are required');
    }
    return this._request('POST', '/api/getssi', params);
  }
}

module.exports = Ohmyfin;
module.exports.OhmyfinError = OhmyfinError;
module.exports.default = Ohmyfin;
