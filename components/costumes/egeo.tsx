/** Egeo's parts (DESIGN.md → The Costume Rule): a mark per page, one stroked ornament on the 22 × 22 box. */
import type { CostumeParts, EmblemArt } from '@/lib/constants/themeCostume';

const mark = (d: string): EmblemArt => ({ viewBox: '0 0 22 22', body: <path d={d} /> });

/** A pediment on four columns: the Panoramica, and any page without its own. */
const TEMPLE = mark('M2 8 L11 2 L20 8 M4 8 V18 M8 8 V18 M14 8 V18 M18 8 V18 M2 20 H20');

const parts: CostumeParts = {
  emblems: {
    hand: { strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round' },
    fallback: TEMPLE,
    pages: {
      panoramica: TEMPLE,
      /** An amphora, its two handles wide. */
      patrimonio: mark(
        'M8 2.5 H14 M9.5 2.5 V6 M12.5 2.5 V6 M9.5 6 C5.5 8.5 6 14.5 9 18 H13 C16 14.5 16.5 8.5 12.5 6 M9.5 4 C4.5 3.5 3.5 8 6.5 10.5 M12.5 4 C17.5 3.5 18.5 8 15.5 10.5 M8 20.5 H14',
      ),
      /** Two waves, on every tab. */
      cashflow: mark(
        'M2 8.5 C5 4 8 4 11 8.5 C14 13 17 13 20 8.5 M2 15.5 C5 11 8 11 11 15.5 C14 20 17 20 20 15.5',
      ),
      /** A balance. */
      analisi: mark('M11 3 V19 M7 19 H15 M4 6 H18 M4 6 L2 12 H6 Z M18 6 L16 12 H20 Z'),
      /** A sprout of two leaves. */
      rendimenti: mark(
        'M11 20 V9 M11 14 C6.5 14 3.5 11.5 3.5 7 C8 7 11 9.5 11 14 Z M11 10 C15.5 10 18.5 7.5 18.5 3 C14 3 11 5.5 11 10 Z',
      ),
      /** A scroll, open. */
      storico: mark(
        'M6 3 H18 V16.5 M6 3 C4 3 3 4 3 6.5 H6 M6 3 V17 C6 19 7 20 9 20 H17 C19 20 20 18.5 20 16.5 H9.5 M9 8 H15 M9 12 H15',
      ),
      /** A meander, on the paths that belong to it too. */
      allocazione: mark('M3 19 V3 H19 V15 H7 V7 H15 V11 H11'),
      /** A pointed shield with a cross. */
      previdenza: mark(
        'M11 2.5 L19 5 V11 C19 15.5 15.5 18.5 11 20.5 C6.5 18.5 3 15.5 3 11 V5 Z M11 7 V15 M7.5 10.5 H14.5',
      ),
      /** A flame with its tongue. */
      fire: mark(
        'M11 2 C12 6 17 8 17 13 C17 17 14 20 11 20 C8 20 5 17 5 13 C5 11 6 9 8 8 C8 10 9 11 10 11 C9 8 10 4 11 2 Z M11 20 C9.5 19 9.5 16 11 14 C12.5 16 12.5 19 11 20',
      ),
      /** A cup. */
      'hall-of-fame': mark(
        'M5 3 H17 C17 10 14.5 13 11 13 C7.5 13 5 10 5 3 Z M11 13 V19 M7 19 H15 M5 5 C1.5 5 2 10 6.5 10 M17 5 C20.5 5 20 10 15.5 10',
      ),
      /** Athena’s owl. */
      assistente: {
        viewBox: '0 0 22 22',
        body: (
          <>
            <path d="M4 3.5 L7.5 5.5 H14.5 L18 3.5 V12 C18 17 14.5 20 11 20 C7.5 20 4 17 4 12 Z M11 13 V15" />
            <circle cx={8} cy={10.5} r={2.2} />
            <circle cx={14} cy={10.5} r={2.2} />
          </>
        ),
      },
      /** A chariot wheel. */
      impostazioni: {
        viewBox: '0 0 22 22',
        body: (
          <>
            <path d="M11 2.5 V8.5 M11 13.5 V19.5 M2.5 11 H8.5 M13.5 11 H19.5 M5 5 L9.2 9.2 M12.8 12.8 L17 17 M17 5 L12.8 9.2 M9.2 12.8 L5 17" />
            <circle cx={11} cy={11} r={8.5} />
            <circle cx={11} cy={11} r={2.5} />
          </>
        ),
      },
    },
  },
};

export default parts;
