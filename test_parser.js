import { normalizeEntry, isLikelyReport } from './parser.js';
import { parseRedditThread } from './reddit.js';

// Fixed so the results do not change as time passes.
const OBSERVED_AT = new Date('2026-06-20T00:00:00Z');

const testCases = [
  {
  "body": "Model: Pebble Time 2\nOrdered: 3/18/2025\nBatch: 1\nDestination: Germany\nColor: Black/Grey\nConfirmation Email: 4/24/2026\nShipped: 5/12/2026\nArrived: 5/22/2026",
  "created": "2026-05-28T12:00:00Z",
  "expected": {
    "arrivalDate": "2026-05-22",
    "status": "Delivered",
    "isLikelyReport": true
  }
},
  {
  "body": "Model: Pebble Time 2\nOrdered: 3/18/2025 04:01:13 PM UTC\nBatch: 1\nDestination: Spain\nColor: Black/Grey\nConfirmation Email: 4/14/2026\nShipped: May 12 2026\n**Arrived: May 26 2026**",
  "created": "2026-05-28T12:00:00Z",
  "expected": {
    "arrivalDate": "2026-05-26",
    "status": "Delivered",
    "isLikelyReport": true
  }
},
  {
  "body": "- Model: Pebble Time 2\n- Ordered: 2025-03-18 04:02:46 PM UTC\n- Batch: 1\n- Destination: Germany\n- Color: Black/Grey\n- Confirmation Email: 2026-04-14\n- Shipped: 2026-05-08\n- Arrived: 2026-05-15",
  "created": "2026-05-28T12:00:00Z",
  "expected": {
    "arrivalDate": "2026-05-15",
    "status": "Delivered",
    "isLikelyReport": true
  }
},
  {
    body: `Today I received an order confirmation and a request to pay taxes and delivery to Finland. Hopefully the delivery won't take many more weeks 😊👍🏼`,
    created: '2025-04-15T12:00:00Z',
    expected: { country: 'Finland', status: 'Unknown', isLikelyReport: false }
  },
  {
    body: `Model: Pebble Time 2\nOrdered: 2025-03-24 02:45 PM EDT\nBatch: 2\nDestination: Toronto, Canada\nColor: Silver/Gray\nConfirmation Email: Not Yet!\nShipped: Not Yet!\nArrived: Not Yet!`,
    created: '2025-03-25T12:00:00Z',
    expected: { device: 'Pebble Time 2', color: 'Silver/Grey', country: 'Canada', batch: 'Batch 2', orderDate: '2025-03-24', orderDateTime: '2025-03-24 18:45 UTC', status: 'Waiting', isLikelyReport: true }
  },
  {
    body: `Model: Pebble Time 2\nOrdered: 4/6/2025 06:48 PM GMT+12\nBatch: 2\nDestination: NZ\nColor: Silver/Grey\nConfirmation Email: TBA\nShipped: TBA\nArrived: TBA\nImport fees: TBA\nTax: TBA\nShipping: $25.00 USD`,
    created: '2025-04-07T12:00:00Z',
    expected: { device: 'Pebble Time 2', color: 'Silver/Grey', country: 'New Zealand', batch: 'Batch 2', orderDate: '2025-04-06', orderDateTime: '2025-04-06 06:48 UTC', status: 'Waiting', isLikelyReport: true }
  },
  {
    body: `* Model: Pebble Time 2\n* Ordered: 2025-04-04\n* Batch: 2\n* Destination: Canada\n* Color: Black/Red\n* Confirmation Email: 05/12/2026\n* Shipped: TBA\n* Arrived: TBA\n* Tax & Tariffs: $66.53 CAD\n* Shipping: $25.00 (incl)`,
    created: '2026-05-13T12:00:00Z',
    expected: { device: 'Pebble Time 2', color: 'Black/Red', country: 'Canada', batch: 'Batch 2', orderDate: '2025-04-04', confirmDate: '2026-05-12', tax: '$66.53 CAD', taxAmount: 66.53, taxCurrency: 'CAD', taxDisplay: '$66.53 CAD', status: 'Confirmed', isLikelyReport: true }
  },
  {
    body: `* Model: Pebble Time 2\n* Ordered: 2025-08-14 12:10 AM GMT+5:30\n* Batch 2\n* Destination : India\n* Color: Black/Grey\n* Confirmation: 2026-05-18 11:17 AM GMT+5:30\n* Shipped: Not yet\n* Delivered: Not yet\n* Tax: $58.75`,
    created: '2026-04-28T18:18:41.000Z',
    expected: { device: 'Pebble Time 2', color: 'Black/Grey', country: 'India', batch: 'Batch 2', orderDate: '2025-08-14', orderDateTime: '2025-08-13 18:40 UTC', confirmDate: '2026-05-18', confirmDateTime: '2026-05-18 05:47 UTC', tax: '$58.75', taxAmount: 58.75, taxCurrency: 'USD', taxDisplay: '$58.75', status: 'Confirmed', isLikelyReport: true }
  },
  {
    body: `Model: Pebble Time 2\nOrdered: 2025-03-18\nDestination: Belgium\nColor: Black/Red\nImport fees: $11,25\nTax: $59,17\nShipping: $25.00`,
    created: '2026-05-14T12:00:00Z',
    expected: { country: 'Belgium', tax: '$11.25', taxAmount: 11.25, taxCurrency: 'USD', taxDisplay: '$11.25', isLikelyReport: true }
  },
  {
    body: `PT2 Silver/Grey Ordered 3/18/2025 04:03:45 PM UTC, Batch 1, South Korea\nAdditional charges: Tarriffs - $38.14`,
    created: '2026-04-25T12:00:00Z',
    expected: { device: 'Pebble Time 2', color: 'Silver/Grey', country: 'South Korea', batch: 'Batch 1', tax: '$38.14', taxAmount: 38.14, taxDisplay: '$38.14', isLikelyReport: true }
  },
  {
    body: `Model: Pebble Time 2\nOrdered: 2025-03-18\nBatch: 1\nDestination: US\nColor: Black/Grey\nShipped: yes\nArrived: yes`,
    created: '2026-05-26T12:00:00Z',
    expected: { device: 'Pebble Time 2', color: 'Black/Grey', country: 'US', batch: 'Batch 1', status: 'Delivered', isLikelyReport: true }
  },
  {
    body: `Model: Pebble Time 2  \nOrdered: 3/18/2025  \nBatch: 1  \nDestination: USA  \nColor: Silver/Blue  \nConfirmation Email: 5/27/2026  \nShipped: 5/28/2026  \nArrived: 6/8/26`,
    created: '2026-06-08T12:00:00Z',
    expected: { device: 'Pebble Time 2', color: 'Silver/Blue', country: 'US', batch: 'Batch 1', orderDate: '2025-03-18', confirmDate: '2026-05-27', shippingDate: '2026-05-28', arrivalDate: '2026-06-08', status: 'Delivered', isLikelyReport: true }
  },
  {
    body: `\\- Model: Pebble Time 2\n\n\\- Ordered: 2025-03-18 10:29 UTC\n\n\\- Batch: 1\n\n\\- Destination: Denmark\n\n\\- Color: Black/Grey\n\n\\- Confirmation Email: 2026-05-13 00:14 UTC\n\n\\- Shipped: 2026-05-19 14:26 UTC\n\n\\- Arrived: 2026-06-01 10:00 UTC`,
    created: '2026-06-01T12:00:00Z',
    expected: { color: 'Black/Grey', country: 'Denmark', orderDate: '2025-03-18', orderDateTime: '2025-03-18 10:29 UTC', confirmDate: '2026-05-13', confirmDateTime: '2026-05-13 00:14 UTC', shippingDate: '2026-05-19', shippingDateTime: '2026-05-19 14:26 UTC', arrivalDate: '2026-06-01', arrivalDateTime: '2026-06-01 10:00 UTC', status: 'Delivered' }
  },
  {
    body: `Model: Pebble Time 2\n\nOrdered: 03/19/2025\n\nBatch: 1\n\nDestination: Bulgaria\n\nColor: Black/Grey\n\nConfirmation Email: 5/13/2026\n\nShipped: 05/19/2026\n\nArrived: 06/03/2026\n\nTax: $58.68\n\nImport Fees: $11.86\n\nShipping: $25.00`,
    created: '2026-06-03T12:00:00Z',
    expected: { color: 'Black/Grey', country: 'Bulgaria', orderDate: '2025-03-19', confirmDate: '2026-05-13', shippingDate: '2026-05-19', arrivalDate: '2026-06-03', tax: '$58.68', status: 'Delivered' }
  },
  {
    body: `Model: Pebble Time 2\n\nOrdered: 2025-03-18 17:02:33 UTC\n\nBatch: 1\n\nDestination: France\n\nColor: Black/Red\n\nConfirmation Email: 2026-05-12 14:37 UTC\n\nShipped: 2026-05-19 13:36 UTC\n\nArrived: 2026-05-29 20:45 UTC\n\nTax: $60.52\n\nNote: Silver/Grey unit also received in the same package (ordered at the same time as the Black/Red)`,
    created: '2026-05-29T22:00:00Z',
    expected: { color: 'Black/Red', country: 'France', orderDate: '2025-03-18', orderDateTime: '2025-03-18 17:02 UTC', confirmDate: '2026-05-12', confirmDateTime: '2026-05-12 14:37 UTC', shippingDate: '2026-05-19', shippingDateTime: '2026-05-19 13:36 UTC', arrivalDate: '2026-05-29', arrivalDateTime: '2026-05-29 20:45 UTC', tax: '$60.52', status: 'Delivered' }
  },
  {
    body: `Model: Pebble Time 2\n\nOrdered: 2025-03-18\n\nBatch: 1\n\nDestination: Canada\n\nColor: Silver/Grey\n\nConfirmation email: 2026-05-27\n\nShipped: 2026-05-29\n\nArrived: 2026-06-06\n\nTax: $45.73`,
    created: '2026-06-06T12:00:00Z',
    expected: { color: 'Silver/Grey', country: 'Canada', orderDate: '2025-03-18', confirmDate: '2026-05-27', shippingDate: '2026-05-29', arrivalDate: '2026-06-06', tax: '$45.73', status: 'Delivered' }
  },
  {
    body: `Model: Pebble Time 2\nOrdered: 2025-03-18\nBatch: 1\nDestination: US\nColor: Black/Grey\nShipped: yes\nDelivered: not yet`,
    created: '2026-05-26T12:00:00Z',
    expected: { device: 'Pebble Time 2', color: 'Black/Grey', country: 'US', batch: 'Batch 1', status: 'Shipped', isLikelyReport: true }
  },
  {
    body: `PT2 Black/Grey ordered 2025-03-20 batch 1 US. Got mine today, finally.`,
    created: '2026-05-26T12:00:00Z',
    expected: { device: 'Pebble Time 2', color: 'Black/Grey', country: 'US', batch: 'Batch 1', status: 'Delivered', isLikelyReport: true }
  },
  {
    body: `• Model: Pebble Time 2

• Ordered: 4/27/2026 07:20:47 PM UTC

• Batch: 5

• Destination: US

• Color: Black

• Confirmation: not yet

• Shipped: not yet

• Arrived: not yet`,
    created: '2026-05-28T12:00:00Z',
    expected: { device: 'Pebble Time 2', color: 'Black/Grey', country: 'US', batch: 'Batch 5', orderDate: '2026-04-27', orderDateTime: '2026-04-27 19:20 UTC', status: 'Waiting', isLikelyReport: true }
  },
  {
    body: `WOOHOO! 

Model: PT2  
Ordered: 29/4/2025  
Batch: 2  
Destination: UK  
Colour: Grey/Silver, Red/Black  
Confirmation email: 13/05/2026  
Shipped: SHIPPING EMAIL JUST ARRIVED - 22/05/26!!  
Arrived: No, but "2 day shipping"`,
    created: '2026-05-28T12:00:00Z',
    expected: { device: 'Pebble Time 2', country: 'UK', batch: 'Batch 2', orderDate: '2025-04-29', confirmDate: '2026-05-13', shippingDate: '2026-05-22', arrivalDate: null, status: 'Shipped', isLikelyReport: true }
  },
  {
    body: `•	⁠Model: Pebble Time 2

•	⁠Ordered: 2026-01-12 11:56:39 PM UTC 
(Batch 4)

•	⁠Destination: Pennsylvania USA 

•	⁠Color: Silver/Grey

•	⁠Confirmation Email: Not Yet

•	⁠Shipped: Not Yet

•	⁠Arrived: Not Yet`,
    created: '2026-05-28T12:00:00Z',
    expected: { device: 'Pebble Time 2', color: 'Silver/Grey', country: 'US', batch: 'Batch 4', orderDate: '2026-01-12', orderDateTime: '2026-01-12 23:56 UTC', status: 'Waiting', isLikelyReport: true }
  },
  {
    body: `Model: Pebble Time 2
Ordered: 2026-06-15
Batch: 6
Destination: US
Color: Black/Grey
Confirmation Email: not yet
Shipped: not yet
Arrived: not yet`,
    created: '2026-06-16T12:00:00Z',
    expected: { device: 'Pebble Time 2', color: 'Black/Grey', country: 'US', batch: 'Batch 6', orderDate: '2026-06-15', status: 'Waiting', isLikelyReport: true }
  },
  {
    body: `Model: Pebble Time 2
Ordered: 2026-03-18
Batch: 001
Destination: US
Color: Silver/Grey
Confirmation Email: not yet
Shipped: not yet
Arrived: not yet`,
    created: '2026-03-19T12:00:00Z',
    expected: { device: 'Pebble Time 2', color: 'Silver/Grey', country: 'US', batch: 'Batch 1', orderDate: '2026-03-18', status: 'Waiting', isLikelyReport: true }
  },
  {
    body: `\\- Model: Pebble Round 2  
\\- Ordered: 2026-01-31 12:00 UTC  
\\- Batch: 1  
\\- Destination: UK  
\\- Color: Silver 20mm  
\\- Confirmation Email: Not yet!  
\\- Shipped: Not yet!  
\\- Arrived: Not yet!`,
    created: '2026-05-28T12:00:00Z',
    expected: { device: 'Pebble Round', color: 'Silver/Grey', country: 'UK', batch: 'Batch 1', orderDate: '2026-01-31', orderDateTime: '2026-01-31 00:00 UTC', status: 'Waiting', isLikelyReport: true }
  }
];

let passed = 0;
let failed = 0;

for (const testCase of testCases) {
  console.log('Input:', JSON.stringify(testCase.body));
  const result = normalizeEntry(testCase, { observedAt: OBSERVED_AT });
  const report = {
    device: result.device,
    color: result.color,
    country: result.country,
    batch: result.batch,
    orderDate: result.orderDate,
    confirmDate: result.confirmDate,
    shippingDate: result.shippingDate,
    arrivalDate: result.arrivalDate,
    orderDateTime: result.orderDateTime,
    confirmDateTime: result.confirmDateTime,
    shippingDateTime: result.shippingDateTime,
    arrivalDateTime: result.arrivalDateTime,
    taxAmount: result.taxAmount,
    taxCurrency: result.taxCurrency,
    taxDisplay: result.taxDisplay,
    tax: result.tax,
    status: result.status,
    isLikelyReport: isLikelyReport(result)
  };
  
  console.log('Result:', JSON.stringify(report, null, 2));
  
  const errors = [];
  for (const [key, expectedValue] of Object.entries(testCase.expected)) {
    if (report[key] !== expectedValue) {
      errors.push(`  ${key}: expected ${JSON.stringify(expectedValue)}, got ${JSON.stringify(report[key])}`);
    }
  }
  
  if (errors.length > 0) {
    console.log('FAILURES:');
    errors.forEach(e => console.log(e));
    failed++;
  } else {
    console.log('PASS');
    passed++;
  }
  console.log('---');
}

console.log(`\nResults: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);

const thread = parseRedditThread([
  {
    data: {
      children: [{
        data: {
          title: 'Shipping Mega Thread',
          created_utc: 1770000000,
          score: 42,
          num_comments: 1
        }
      }]
    }
  },
  {
    data: {
      children: [{
        kind: 't1',
        data: {
          id: 'abc123',
          link_id: 't3_post123',
          author: 'test_user',
          body: 'Model: Pebble Time 2\nOrdered: 2025-03-24\nBatch: 2\nDestination: Canada\nColor: Silver/Grey',
          created_utc: 1770000001,
          score: 5,
          permalink: '/r/pebble/comments/post123/shipping_mega_thread/abc123/'
        }
      }]
    }
  }
]);

if (thread.entries[0]?.permalink !== 'https://www.reddit.com/r/pebble/comments/post123/shipping_mega_thread/abc123/') {
  console.log('FAILURES:');
  console.log(`  permalink: expected Reddit source URL, got ${JSON.stringify(thread.entries[0]?.permalink)}`);
  process.exit(1);
}

console.log('Permalink test: PASS');
