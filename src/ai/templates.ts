import type { BilingualText, FactKey, GroupFocus } from '../engine/facts';

export type WordingVariant = 'short' | 'explained';

export type ClaimValueSlot =
  | { kind: 'direction'; fact: FactKey; focus?: GroupFocus }
  | { kind: 'lots'; fact: FactKey; focus?: GroupFocus; which?: 'from' | 'to'; sign: 'abs' | 'explicit' }
  | { kind: 'price'; fact: FactKey; which: 'display' | 'from' | 'to' }
  | { kind: 'count'; fact: FactKey }
  | { kind: 'fact_date'; fact: FactKey; which: 'start' | 'end' }
  | { kind: 'day_span'; fact: FactKey; which: 'first' | 'last' }
  | { kind: 'sensitivity_broker'; fact: FactKey }
  | { kind: 'sensitivity_lots'; fact: FactKey; which: 'baseline' | 'overridden'; focus: GroupFocus }
  | { kind: 'dates_list'; fact: FactKey; which: 'excluded' | 'missing' }
  | { kind: 'rank_position'; fact: FactKey; broker: string }
  | { kind: 'ranking_lots'; fact: FactKey; broker: string; sign: 'abs' | 'explicit' };

export type TemplateNode = { kind: 'text'; text: BilingualText } | { kind: 'slot'; slot: ClaimValueSlot };

export interface ClaimTemplate {
  short: TemplateNode[];
  explained: TemplateNode[];
}

const text = (en: string, id: string): TemplateNode => ({ kind: 'text', text: { en, id } });
const slot = (value: ClaimValueSlot): TemplateNode => ({ kind: 'slot', slot: value });

export const CAVEATS = {
  visible_sample: {
    en: 'Visible top-nine-per-side sample only; brokers outside the sample are unknown.',
    id: 'Hanya sampel sembilan teratas per sisi yang terlihat; broker di luar sampel tidak diketahui.',
  },
  team_mapping: {
    en: 'Group labels are team mapping and do not establish customer identity.',
    id: 'Label grup adalah pemetaan tim dan tidak menetapkan identitas nasabah.',
  },
  implied_reference: {
    en: 'Net-flow implied price reference, not an official close, VWAP, cost basis or executable quote.',
    id: 'Referensi harga tersirat arus bersih, bukan penutup resmi, VWAP, biaya perolehan, atau kutipan yang dapat dieksekusi.',
  },
  reversal: {
    en: 'Opposite observed net directions through one broker, not a proven same-client round trip.',
    id: 'Arah bersih terobservasi yang berlawanan melalui satu broker, bukan pembalikan putaran klien yang sama yang terbukti.',
  },
  unknown_not_zero: {
    en: 'Missing sessions and brokers outside the sample are unknown, not zero.',
    id: 'Sesi yang hilang dan broker di luar sampel tidak diketahui, bukan nol.',
  },
} as const;

export type CaveatKey = keyof typeof CAVEATS;

export const CLAIM_TEMPLATES: Record<string, ClaimTemplate> = {
  'CL-OBS-C02': {
    short: [text('Session count for the window.', 'Jumlah sesi untuk jendela.')],
    explained: [
      text('The visible broker summary captured ', 'Ringkasan broker yang terlihat menangkap '),
      slot({ kind: 'count', fact: 'C02' }),
      text(' market sessions between ', ' sesi pasar antara '),
      slot({ kind: 'fact_date', fact: 'C02', which: 'start' }),
      text(' and ', ' dan '),
      slot({ kind: 'fact_date', fact: 'C02', which: 'end' }),
      text('.', '.'),
    ],
  },
  'CL-OBS-C04': {
    short: [text('Net lots of app-facing brokers.', 'Lot bersih broker app-facing.')],
    explained: [
      text('App-facing brokers were ', 'Broker app-facing menjadi '),
      slot({ kind: 'direction', fact: 'C04', focus: 'app_facing' }),
      text(' of about ', ' sekitar '),
      slot({ kind: 'lots', fact: 'C04', focus: 'app_facing', sign: 'abs' }),
      text(' lots from ', ' lot dari '),
      slot({ kind: 'fact_date', fact: 'C04', which: 'start' }),
      text(' to ', ' hingga '),
      slot({ kind: 'fact_date', fact: 'C04', which: 'end' }),
      text('.', '.'),
    ],
  },
  'CL-OBS-C05': {
    short: [text('Net lots of institution-facing brokers.', 'Lot bersih broker institution-facing.')],
    explained: [
      text('Institution-facing brokers were ', 'Broker institution-facing menjadi '),
      slot({ kind: 'direction', fact: 'C05', focus: 'institution_facing' }),
      text(' of about ', ' sekitar '),
      slot({ kind: 'lots', fact: 'C05', focus: 'institution_facing', sign: 'abs' }),
      text(' lots from ', ' lot dari '),
      slot({ kind: 'fact_date', fact: 'C05', which: 'start' }),
      text(' to ', ' hingga '),
      slot({ kind: 'fact_date', fact: 'C05', which: 'end' }),
      text('.', '.'),
    ],
  },
  'CL-OBS-C06': {
    short: [text('Net lots of other / mixed and unclassified brokers.', 'Lot bersih broker lain / campuran dan tak terklasifikasi.')],
    explained: [
      text('Other / mixed and unclassified brokers were ', 'Broker lain / campuran dan tak terklasifikasi menjadi '),
      slot({ kind: 'direction', fact: 'C06', focus: 'combined_other' }),
      text(' of about ', ' sekitar '),
      slot({ kind: 'lots', fact: 'C06', focus: 'combined_other', sign: 'abs' }),
      text(' lots in the visible sample.', ' lot dalam sampel yang terlihat.'),
    ],
  },
  'CL-OBS-C07': {
    short: [text('Signed total of the visible sample.', 'Total bertanda dari sampel yang terlihat.')],
    explained: [
      text('The visible sample residual (all brokers) was ', 'Residu sampel yang terlihat (semua broker) adalah '),
      slot({ kind: 'lots', fact: 'C07', focus: 'residual', sign: 'explicit' }),
      text(' lots between ', ' lot antara '),
      slot({ kind: 'fact_date', fact: 'C07', which: 'start' }),
      text(' and ', ' dan '),
      slot({ kind: 'fact_date', fact: 'C07', which: 'end' }),
      text('.', '.'),
    ],
  },
  'CL-OBS-C08': {
    short: [text('Largest visible net buyers by lots.', 'Pembeli bersih terlihat terbesar berdasarkan lot.')],
    explained: [
      text('Brokers ranked by visible net-buy lots inside the top-nine-per-side sample.', 'Broker diperingkat berdasarkan lot beli bersih yang terlihat di dalam sampel sembilan teratas per sisi.'),
    ],
  },
  'CL-OBS-C09': {
    short: [text('Largest visible net sellers by lots.', 'Penjual bersih terlihat terbesar berdasarkan lot.')],
    explained: [
      text('Brokers ranked by visible net-sell lots inside the top-nine-per-side sample.', 'Broker diperingkat berdasarkan lot jual bersih yang terlihat di dalam sampel sembilan teratas per sisi.'),
    ],
  },
  'CL-OBS-C10': {
    short: [text('Window average net-flow implied price reference.', 'Rata-rata jendela referensi harga tersirat arus bersih.')],
    explained: [
      text(
        'The average net-flow implied price reference between ',
        'Rata-rata referensi harga tersirat arus bersih antara ',
      ),
      slot({ kind: 'fact_date', fact: 'C10', which: 'start' }),
      text(' and ', ' dan '),
      slot({ kind: 'fact_date', fact: 'C10', which: 'end' }),
      text(' is about ', ' adalah sekitar '),
      slot({ kind: 'price', fact: 'C10', which: 'display' }),
      text('.', '.'),
    ],
  },
  'CL-OBS-C12': {
    short: [text('Institution-facing positive streak.', 'Rentetan positif institution-facing.')],
    explained: [
      text('Institution-facing brokers were net buyers in each of the last five sessions (', 'Broker institution-facing menjadi pembeli bersih di masing-masing dari lima sesi terakhir ('),
      slot({ kind: 'fact_date', fact: 'C12', which: 'start' }),
      text(' to ', ' hingga '),
      slot({ kind: 'fact_date', fact: 'C12', which: 'end' }),
      text(', visible sample).', ', sampel yang terlihat).'),
    ],
  },
  'CL-OBS-C13': {
    short: [text('Institution-facing main-buyer streak.', 'Rentetan pembeli utama institution-facing.')],
    explained: [
      text('Institution-facing brokers were the strictly largest visible net-buying group in each of the last five sessions (', 'Broker institution-facing adalah grup pembelian bersih terlihat yang terbesar secara ketat di masing-masing dari lima sesi terakhir ('),
      slot({ kind: 'fact_date', fact: 'C13', which: 'start' }),
      text(' to ', ' hingga '),
      slot({ kind: 'fact_date', fact: 'C13', which: 'end' }),
      text(', visible sample).', ', sampel yang terlihat).'),
    ],
  },
  'CL-OBS-C15': {
    short: [text('ES visible net selling.', 'Penjualan bersih ES yang terlihat.')],
    explained: [
      text('ES was ', 'ES menjadi '),
      slot({ kind: 'direction', fact: 'C15' }),
      text(' of about ', ' sekitar '),
      slot({ kind: 'lots', fact: 'C15', sign: 'abs' }),
      text(' lots across ', ' lot selama '),
      slot({ kind: 'count', fact: 'C15' }),
      text(' visible sessions (', ' sesi terlihat ('),
      slot({ kind: 'day_span', fact: 'C15', which: 'first' }),
      text(' to ', ' hingga '),
      slot({ kind: 'day_span', fact: 'C15', which: 'last' }),
      text(').', ').'),
    ],
  },
  'CL-OBS-C16': {
    short: [text('CC observed direction change.', 'Perubahan arah terobservasi CC.')],
    explained: [
      text('CC swung from ', 'CC berayun dari '),
      slot({ kind: 'lots', fact: 'C16', which: 'from', sign: 'explicit' }),
      text(' lots on ', ' lot pada '),
      slot({ kind: 'fact_date', fact: 'C16', which: 'start' }),
      text(' to ', ' menjadi '),
      slot({ kind: 'lots', fact: 'C16', which: 'to', sign: 'explicit' }),
      text(' lots on ', ' lot pada '),
      slot({ kind: 'fact_date', fact: 'C16', which: 'end' }),
      text('.', '.'),
    ],
  },
  'CL-OBS-C17': {
    short: [text('AZ observed direction change.', 'Perubahan arah terobservasi AZ.')],
    explained: [
      text('AZ swung from ', 'AZ berayun dari '),
      slot({ kind: 'lots', fact: 'C17', which: 'from', sign: 'explicit' }),
      text(' lots on ', ' lot pada '),
      slot({ kind: 'fact_date', fact: 'C17', which: 'start' }),
      text(' to ', ' menjadi '),
      slot({ kind: 'lots', fact: 'C17', which: 'to', sign: 'explicit' }),
      text(' lots on ', ' lot pada '),
      slot({ kind: 'fact_date', fact: 'C17', which: 'end' }),
      text('.', '.'),
    ],
  },
  'CL-OBS-C25': {
    short: [text('Change versus the previous session.', 'Perubahan terhadap sesi sebelumnya.')],
    explained: [
      text('Group nets of the previous captured session and the selected session.', 'Lot grup dari sesi tertangkap sebelumnya dan sesi yang dipilih.'),
    ],
  },
  'CL-INT-C11': {
    short: [text('Move in the daily net-flow implied price reference.', 'Pergerakan referensi harga tersirat arus bersih harian.')],
    explained: [
      text('The net-flow implied price reference moved from about ', 'Referensi harga tersirat arus bersih bergerak dari sekitar '),
      slot({ kind: 'price', fact: 'C11', which: 'from' }),
      text(' to ', ' menjadi '),
      slot({ kind: 'price', fact: 'C11', which: 'to' }),
      text(' between ', ' antara '),
      slot({ kind: 'fact_date', fact: 'C11', which: 'start' }),
      text(' and ', ' dan '),
      slot({ kind: 'fact_date', fact: 'C11', which: 'end' }),
      text('.', '.'),
    ],
  },
  'CL-INT-C18': {
    short: [text('Label sensitivity of the largest institution-facing buyer.', 'Sensitivitas label pembeli institution-facing terbesar.')],
    explained: [
      text('If ', 'Jika '),
      slot({ kind: 'sensitivity_broker', fact: 'C18' }),
      text(
        ', the largest visible institution-facing buyer, is moved to Unknown, the institution-facing net falls from about ',
        ', broker pembeli institution-facing terbesar yang terlihat, dipindahkan ke tidak terklasifikasi, lot bersih institution-facing turun dari sekitar ',
      ),
      slot({ kind: 'sensitivity_lots', fact: 'C18', which: 'baseline', focus: 'institution_facing' }),
      text(' to ', ' ke '),
      slot({ kind: 'sensitivity_lots', fact: 'C18', which: 'overridden', focus: 'institution_facing' }),
      text(' lots.', ' lot.'),
    ],
  },
  'CL-UNK-C01': {
    short: [text('Excluded session, with reason.', 'Sesi yang dikeluarkan, dengan alasannya.')],
    explained: [
      slot({ kind: 'dates_list', fact: 'C01', which: 'excluded' }),
      text(
        ' is excluded: overlapping screenshots put the same brokers on both sides.',
        ' dikeluarkan: tangkapan layar yang tumpang tindih menempatkan broker yang sama di kedua sisi.',
      ),
    ],
  },
  'CL-UNK-C03': {
    short: [text('Sessions not captured.', 'Sesi yang tidak terekam.')],
    explained: [
      slot({ kind: 'dates_list', fact: 'C03', which: 'missing' }),
      text(
        ' was not captured, so its flows are unknown, not zero.',
        ' tidak terekam, sehingga arusnya tidak diketahui, bukan nol.',
      ),
    ],
  },
  'CL-UNK-C24': {
    short: [text('End clients unknown.', 'Nasabah akhir tidak diketahui.')],
    explained: [
      text(
        'Who the end clients are, and whether they still hold the shares.',
        'Siapa nasabah akhirnya, dan apakah mereka masih memegang sahamnya.',
      ),
    ],
  },
  'CL-SUP-INST-LED': {
    short: [text('Supports: institution-facing brokers led visible net buying.', 'Mendukung: broker institution-facing memimpin pembelian bersih yang terlihat.')],
    explained: [
      text('Institution-facing brokers had positive visible net lots and a passing five-session positive streak.', 'Broker institution-facing memiliki lot bersih positif yang terlihat dan rentetan positif lima sesi yang lulus.'),
    ],
  },
  'CL-CON-INST-LED': {
    short: [text('Contradicts: institution-facing leadership.', 'Menentang: kepemimpinan institution-facing.')],
    explained: [
      text('Institution-facing visible net lots were not positive, or the five-session positive streak failed.', 'Lot bersih institution-facing yang terlihat tidak positif, atau rentetan positif lima sesi gagal.'),
    ],
  },
  'CL-SUP-APP-SELLING': {
    short: [text('Supports: app-facing brokers were net sellers.', 'Mendukung: broker app-facing menjadi penjual bersih.')],
    explained: [
      text('App-facing brokers’ visible net lots are negative between ', 'Lot bersih broker app-facing yang terlihat negatif antara '),
      slot({ kind: 'fact_date', fact: 'C04', which: 'start' }),
      text(' and ', ' dan '),
      slot({ kind: 'fact_date', fact: 'C04', which: 'end' }),
      text('.', '.'),
    ],
  },
  'CL-CON-APP-SELLING': {
    short: [text('Contradicts: app-facing selling.', 'Menentang: penjualan app-facing.')],
    explained: [
      text('App-facing brokers’ visible net lots are positive between ', 'Lot bersih broker app-facing yang terlihat positif antara '),
      slot({ kind: 'fact_date', fact: 'C04', which: 'start' }),
      text(' and ', ' dan '),
      slot({ kind: 'fact_date', fact: 'C04', which: 'end' }),
      text('.', '.'),
    ],
  },
  'CL-SUP-HP-BUYER': {
    short: [text('Supports: HP appears among the largest visible net buyers.', 'Mendukung: HP muncul di antara pembeli bersih terlihat terbesar.')],
    explained: [
      text('HP was the ', 'HP adalah pembeli bersih terlihat '),
      slot({ kind: 'rank_position', fact: 'C08', broker: 'HP' }),
      text(' visible net buyer between ', ' antara '),
      slot({ kind: 'fact_date', fact: 'C08', which: 'start' }),
      text(' and ', ' dan '),
      slot({ kind: 'fact_date', fact: 'C08', which: 'end' }),
      text(' with about ', ' dengan sekitar '),
      slot({ kind: 'ranking_lots', fact: 'C08', broker: 'HP', sign: 'abs' }),
      text(' net-bought lots.', ' lot beli bersih.'),
    ],
  },
  'CL-CON-HP-SELLER': {
    short: [text('Contradicts: HP appears among the largest visible net sellers.', 'Menentang: HP muncul di antara penjual bersih terlihat terbesar.')],
    explained: [
      text('HP was the ', 'HP adalah penjual bersih terlihat '),
      slot({ kind: 'rank_position', fact: 'C09', broker: 'HP' }),
      text(' visible net seller between ', ' antara '),
      slot({ kind: 'fact_date', fact: 'C09', which: 'start' }),
      text(' and ', ' dan '),
      slot({ kind: 'fact_date', fact: 'C09', which: 'end' }),
      text(' with about ', ' dengan sekitar '),
      slot({ kind: 'ranking_lots', fact: 'C09', broker: 'HP', sign: 'abs' }),
      text(' net-sold lots.', ' lot jual bersih.'),
    ],
  },
  'CL-SUP-PRICE-RISE': {
    short: [text('Supports: the daily net-flow implied price reference rose.', 'Mendukung: referensi harga tersirat arus bersih harian naik.')],
    explained: [
      text('The net-flow implied price reference rose from about ', 'Referensi harga tersirat arus bersih naik dari sekitar '),
      slot({ kind: 'price', fact: 'C11', which: 'from' }),
      text(' to ', ' ke '),
      slot({ kind: 'price', fact: 'C11', which: 'to' }),
      text('.', '.'),
    ],
  },
  'CL-CON-PRICE-RISE': {
    short: [text('Contradicts: the daily net-flow implied price reference fell.', 'Menentang: referensi harga tersirat arus bersih harian turun.')],
    explained: [
      text('The net-flow implied price reference fell from about ', 'Referensi harga tersirat arus bersih turun dari sekitar '),
      slot({ kind: 'price', fact: 'C11', which: 'from' }),
      text(' to ', ' ke '),
      slot({ kind: 'price', fact: 'C11', which: 'to' }),
      text('.', '.'),
    ],
  },
  'CL-UNK-HP-INTENT': {
    short: [
      text(
        'Whether HP’s visible net flow reflects informed positioning or routine client orders cannot be determined from broker summaries.',
        'Apakah arus bersih HP yang terlihat mencerminkan posisi berinformasi atau pesanan klien rutin tidak dapat ditentukan dari ringkasan broker.',
      ),
    ],
    explained: [
      text(
        'Whether HP’s visible net flow reflects informed positioning or routine client orders cannot be determined from broker summaries.',
        'Apakah arus bersih HP yang terlihat mencerminkan posisi berinformasi atau pesanan klien rutin tidak dapat ditentukan dari ringkasan broker.',
      ),
    ],
  },
  'CL-UNK-BUSINESS-PROOF': {
    short: [
      text(
        'Whether the price rise reflects an improvement in the business cannot be determined from broker flow data.',
        'Apakah kenaikan harga mencerminkan perbaikan bisnis tidak dapat ditentukan dari data arus broker.',
      ),
    ],
    explained: [
      text(
        'Whether the price rise reflects an improvement in the business cannot be determined from broker flow data.',
        'Apakah kenaikan harga mencerminkan perbaikan bisnis tidak dapat ditentukan dari data arus broker.',
      ),
    ],
  },
};

export interface CuratedQuestion {
  text: BilingualText;
  claim_ids: readonly string[];
  follow_up_ids: readonly string[];
}

export const CURATED_QUESTIONS: Record<string, CuratedQuestion> = {
  'Q-WINDOW-NET': {
    text: {
      en: 'Who was buying and selling in the window?',
      id: 'Siapa yang membeli dan menjual dalam jendela?',
    },
    claim_ids: ['CL-OBS-C05', 'CL-OBS-C04', 'CL-OBS-C06', 'CL-OBS-C08', 'CL-OBS-C09'],
    follow_up_ids: ['Q-STREAK', 'Q-LABELS'],
  },
  'Q-STREAK': {
    text: {
      en: 'Did institution-facing brokers keep buying?',
      id: 'Apakah broker institution-facing terus membeli?',
    },
    claim_ids: ['CL-OBS-C12', 'CL-OBS-C13', 'CL-SUP-INST-LED', 'CL-CON-INST-LED'],
    follow_up_ids: ['Q-WINDOW-NET', 'Q-LABELS'],
  },
  'Q-LABELS': {
    text: {
      en: 'How are brokers grouped?',
      id: 'Bagaimana broker dikelompokkan?',
    },
    claim_ids: ['CL-UNK-C24', 'CL-INT-C18'],
    follow_up_ids: ['Q-WINDOW-NET'],
  },
  'Q-THESIS-INST': {
    text: {
      en: 'Institutions are accumulating',
      id: 'Institusi sedang mengakumulasi',
    },
    claim_ids: ['CL-SUP-INST-LED', 'CL-CON-INST-LED', 'CL-OBS-C05', 'CL-OBS-C12', 'CL-UNK-C24'],
    follow_up_ids: ['Q-THESIS-HP', 'Q-THESIS-PRICE'],
  },
  'Q-THESIS-HP': {
    text: {
      en: 'HP is smart money',
      id: 'HP adalah smart money',
    },
    claim_ids: ['CL-SUP-HP-BUYER', 'CL-CON-HP-SELLER', 'CL-OBS-C08', 'CL-OBS-C09', 'CL-UNK-HP-INTENT'],
    follow_up_ids: ['Q-THESIS-INST', 'Q-THESIS-PRICE'],
  },
  'Q-THESIS-PRICE': {
    text: {
      en: 'The price rise proves the business improved',
      id: 'Kenaikan harga membuktikan bisnis membaik',
    },
    claim_ids: ['CL-SUP-PRICE-RISE', 'CL-CON-PRICE-RISE', 'CL-INT-C11', 'CL-UNK-BUSINESS-PROOF'],
    follow_up_ids: ['Q-THESIS-INST', 'Q-THESIS-HP'],
  },
};
