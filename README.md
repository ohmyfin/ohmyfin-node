# Ohmyfin Node.js SDK

[![npm version](https://img.shields.io/npm/v/ohmyfin.svg)](https://www.npmjs.com/package/ohmyfin)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

Sanctions screening and payment checks from Node.js: the official SDK for the [Ohmyfin API](https://ohmyfin.ai/sanctions-screening).

Screen a person or a company against sanctions and politically exposed person (PEP) lists in one call, and keep the record: the answer, the lists and their dates, a report number. Check a cross-border payment before you send it, find correspondent banks, follow a payment's status. Ohmyfin Limited, UK company number 15431563, previously known as TrackMySwift.

## Features

- **Sanctions Screening** - Screen a name against sanctions, watchlist and PEP lists
- **Transaction Tracking** - Follow a cross-border payment by its UETR or reference
- **Payment Validation** - Validate transactions before sending (BIC, IBAN, sanctions)
- **SSI Data** - Access Standard Settlement Instructions and correspondent banking data

## Installation

```bash
npm install github:ohmyfin/ohmyfin-node
```

## Quick Start

Get your API key at [https://ohmyfin.ai/profile/api](https://ohmyfin.ai/profile/api): a free account has it at once. The production key screens; the test key gives every name the same sample.

`screen()` works with every key. `track()`, `validate()` and `getSSI()` come with the Corporate and FI plans.

```javascript
// screen.mjs
import { writeFileSync } from 'fs';
import Ohmyfin from 'ohmyfin';

const client = new Ohmyfin({
  apiKey: 'your-api-key'
});

// Screen a name
const result = await client.screen({ name: 'Example Trading FZE' });

console.log(result.recommended_action); // 'BLOCK', 'REVIEW', 'MONITOR', 'INFORM' or 'CLEAR'

// Keep the record for your auditor
writeFileSync(`${result.report_id}.json`, JSON.stringify(result, null, 2));
```

Run it with `node screen.mjs`. In CommonJS: `const Ohmyfin = require('ohmyfin')`, and `await` inside an async function.

## API Reference

### Constructor

```javascript
const client = new Ohmyfin({
  apiKey: 'your-api-key',     // Required - get yours at https://ohmyfin.ai/profile/api
  baseUrl: 'https://ohmyfin.ai', // Optional
  timeout: 30000              // Optional - request timeout in ms
});
```

### screen(params)

Screen a name against sanctions, watchlist and PEP lists.

```javascript
const result = await client.screen({
  name: 'Example Trading FZE',
  entity_type: 'organization',            // Optional
  address: 'Dubai, United Arab Emirates'  // Optional
});
```

| Argument | What it is |
|---|---|
| `name` | the person or company, 2 to 255 characters. **Required** |
| `threshold` | how close a name must be, 0.6 to 0.95 (default 0.8) |
| `max_results` | how many matches to return, 1 to 100 (default 50) |
| `include_lists` | an array: search only these lists, e.g. `['OFAC: SDN']` ([all names](https://ohmyfin.ai/api/v5/sanctions/lists)) |
| `exclude_lists` | an array: leave these lists out (use one of the two) |
| `entity_type` | `person`, `organization` (a company), `vessel` or `aircraft` |
| `date_of_birth` | `YYYY-MM-DD` |
| `nationality` | the country in English, e.g. `Germany` |
| `address` | one line, with the country in English |
| `identifiers` | an array: company, passport or tax numbers |

The search is by name. The last five tell your customer from a listed party of the same name.

**Response:** the main fields ([all of them](https://ohmyfin.ai/docs/api))
```javascript
{
  query: 'Example Trading FZE',
  recommended_action: 'BLOCK',
  total_matches: 1,
  matches: [
    {
      name: 'EXAMPLE TRADING FZE',
      list_name: 'OFAC: SDN',
      match_score: 0.95,
      action: 'BLOCK',
      list_last_update: '2026-12-18T14:05:00+00:00'
    }
  ],
  lists_searched: { count: 330, total_available: 330 },
  lists_as_of: {
    oldest_update: '2026-10-30T06:00:00+00:00',
    newest_update: '2026-12-30T04:10:00+00:00'
  },
  screened_at: '2026-12-30T12:34:56+00:00',
  report_id: 'SCR-00000123',
  report_hash: '4756f9f24173cb68307f506e056bb18f...'
}
```

**What to do with `recommended_action`:**

| Answer | What to do |
|---|---|
| `BLOCK` | stop: the name matches a sanctions listing |
| `REVIEW` | a person compares the match with your customer |
| `MONITOR`, `INFORM` | no person needed: keep the matches on file |
| `CLEAR` | no listed party matched on the lists searched |

When `completeness` has `total_complete: false`, the search stopped before the last listed party of that name: hold it, and screen again with more of the name.

When you sent details such as a birth date, `secondary_filtered` lists the rows they ruled out. A row there with a `name_score` of 0.95 or more: a person compares it, whatever the answer.

**Keep the whole answer with the customer's file.** Your auditor looks for:

| Field | What it is |
|---|---|
| `query`, `screened_at` | the name you screened, and when (UTC) |
| `recommended_action` | the answer |
| `total_matches`, `matches` | the listed parties found, each with its list, score and the list's date |
| `lists_searched`, `lists_as_of` | how many lists were searched, their oldest and newest update |
| `checked` | when nothing matched: the main lists by name and date |
| `report_id`, `report_hash` | the record's number and fingerprint: anyone can [check them](https://ohmyfin.ai/sanctions/verify) |
| `stored_report` | on a paid plan: where we keep the record for six years |

### track(params)

Track a SWIFT transaction by UETR or reference.

```javascript
const result = await client.track({
  uetr: '97ed4827-7b6f-4491-a06f-b548d5a7512d', // or use 'ref'
  amount: 10000,
  date: '2024-01-15',
  currency: 'USD'
});
```

**Response:**
```javascript
{
  status: 'in progress',  // 'success', 'rejected', 'on hold', 'unknown'
  lastupdate: '2024-01-15',
  details: [
    {
      id: 0,
      bank: 'JP MORGAN CHASE',
      swift: 'CHASUS33',
      status: 'success',
      reason: '',
      route: 'confirmed'
    }
  ],
  limits: { daily: 100, monthly: 1000, annual: 10000 }
}
```

### validate(params)

Validate a transaction before sending.

```javascript
const result = await client.validate({
  beneficiary_bic: 'DEUTDEFF',
  currency: 'EUR',
  beneficiary_iban: 'DE89370400440532013000',
  correspondent_bic: 'COBADEFF',  // Optional
  sender_bic: 'CHASUS33'          // Optional
});
```

**Response:**
```javascript
{
  beneficiary_bic: { status: 'ok' },
  beneficiary_iban: { status: 'ok' },
  correspondent_bic: {
    status: 'warning',
    details: 'Not the preferred correspondent'
  },
  avg_business_days: 1,
  available_correspondents: [
    { corresBIC: 'COBADEFF', is_preferred: true }
  ]
}
```

### getSSI(params)

Get Standard Settlement Instructions for a bank.

```javascript
const ssi = await client.getSSI({
  swift: 'DEUTDEFF',
  currency: 'EUR'
});
```

**Response:**
```javascript
{
  correspondents: [
    {
      id: 1,
      bank: 'COMMERZBANK AG',
      swift: 'COBADEFF',
      currency: 'EUR',
      account: '400886700401',
      is_preferred: true
    }
  ],
  currencies: ['EUR', 'USD', 'GBP']
}
```

## Error Handling

```javascript
import { OhmyfinError } from 'ohmyfin';

try {
  const result = await client.screen({ name: 'Example Trading FZE' });
} catch (error) {
  if (!(error instanceof OhmyfinError)) throw error;
  console.log(error.statusCode);  // HTTP status code
  console.log(error.message);     // What the API says
  console.log(error.errors);      // Validation errors, by argument
}
```

When `screen()` fails:

| `statusCode` | What to do |
|---|---|
| `400`, `422` | correct the argument the message names |
| `401`, `403` | check your key and your plan |
| `429` | your calls are used up: the message names the limit |
| `500` and above | the screen did not finish: send it again in a minute |
| `0`, `408` | no connection, or no answer in time: send it again |

An error is not a `CLEAR`: screen the name again until it has an answer.

## TypeScript Support

This package includes TypeScript definitions.

```typescript
import Ohmyfin, { type ScreenResult, type TrackResult } from 'ohmyfin';

const client = new Ohmyfin({ apiKey: 'your-key' });
const screened: ScreenResult = await client.screen({ name: 'Example Trading FZE' });
```

## Links

- **Sanctions screening:** [https://ohmyfin.ai/sanctions-screening](https://ohmyfin.ai/sanctions-screening)
- **API Documentation:** [https://ohmyfin.ai/docs/api](https://ohmyfin.ai/docs/api)
- **Get API Key:** [https://ohmyfin.ai/profile/api](https://ohmyfin.ai/profile/api)
- **Support:** hello [at] ohmyfin.ai

## About Ohmyfin

[Ohmyfin](https://ohmyfin.ai) (previously known as TrackMySwift) is a software platform providing sanctions screening, transaction tracking, validation, and correspondent banking reference data. We serve individuals, businesses, and financial institutions worldwide.

**We do not provide any financial services.**

## Trademarks

Ohmyfin Limited, UK registered trade mark no. UK00004317799. All rights reserved.

SWIFT, BIC, UETR, and related terms are trademarks owned by S.W.I.F.T. SC, headquartered at Avenue Adele 1, 1310 La Hulpe, Belgium. Ohmyfin is not affiliated with S.W.I.F.T. SC. Other product and company names mentioned herein may be trademarks of their respective owners.

## License

MIT License - see [LICENSE](LICENSE) file.
