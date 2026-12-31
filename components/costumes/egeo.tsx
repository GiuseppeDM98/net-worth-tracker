/** Egeo's parts (DESIGN.md → The Costume Rule): a mark per page, one stroked ornament on the 22 × 22 box. */
import type { CostumeParts, EmblemArt } from '@/lib/constants/themeCostume';

const mark = (d: string): EmblemArt => ({ viewBox: '0 0 22 22', body: <path d={d} /> });

const parts: CostumeParts = {
  emblems: {
    hand: { strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round' },
    /** A pediment on four columns: the Panoramica, and any page without its own. */
    fallback: mark('M2 8 L11 2 L20 8 M4 8 V18 M8 8 V18 M14 8 V18 M18 8 V18 M2 20 H20'),
    pages: {
      /** An amphora, its two handles. */
      patrimonio: mark(
        'M8 2 H14 M9 2 V5 M13 2 V5 M9 5 C4 7 4 14 8 18 H14 C18 14 18 7 13 5 M9 20 H13 M10 18 V20 M12 18 V20 M9 3.5 C6 4 5.5 7 7 9 M13 3.5 C16 4 16.5 7 15 9',
      ),
      /** Two waves, on every tab. */
      cashflow: mark(
        'M2 9 C4 6 6 6 7 9 C8 12 10 12 11 9 C12 6 14 6 15 9 C16 12 18 12 20 9 M2 15 C4 12 6 12 7 15 C8 18 10 18 11 15 C12 12 14 12 15 15 C16 18 18 18 20 15',
      ),
      /** A balance. */
      analisi: mark('M11 3 V19 M7 19 H15 M4 6 H18 M4 6 L2 12 H6 Z M18 6 L16 12 H20 Z'),
      /** A laurel branch. */
      rendimenti: mark(
        'M6 19 C9 15 11 10 12 3 M9 15 C7 15 5 13 5 11 C7 11 9 13 9 15 M11 10 C9 9 8 7 9 5 C11 6 11 8 11 10',
      ),
      /** A scroll. */
      storico: mark(
        'M5 4 H15 C17 4 17 7 15 7 H5 M5 4 C3 4 3 7 5 7 M7 7 V18 M13 7 V18 M5 18 H15 C17 18 17 21 15 21 H5 C3 21 3 18 5 18',
      ),
      /** A meander, on the paths that belong to it too. */
      allocazione: mark('M3 19 V3 H19 V15 H7 V7 H15 V11 H11'),
      /** A round shield, two circles on one centre. */
      previdenza: {
        viewBox: '0 0 22 22',
        body: (
          <>
            <circle cx={11} cy={11} r={8} />
            <circle cx={11} cy={11} r={3} />
          </>
        ),
      },
      /** A flame. */
      fire: mark('M11 3 C14 7 16 10 14 13 C16 12 17 14 16 16 C15 19 7 19 6 16 C5 13 8 9 11 3 M9 20 H13'),
      /** A wreath. */
      'hall-of-fame': mark(
        'M7 19 C2 15 2 7 7 3 M15 19 C20 15 20 7 15 3 M5 15 L3 14 M4 11 L2 10 M5 7 L3 6 M17 15 L19 14 M18 11 L20 10 M17 7 L19 6',
      ),
      /** An oil lamp. */
      assistente: mark('M3 12 H14 C16 12 18 11 20 9 C19 13 17 17 11 17 C7 17 4 15 3 12 Z M11 12 C11 10 12 9 11 7'),
      /** A column. */
      impostazioni: mark(
        'M6 4 H16 M6 4 C4 4 4 7 6 7 M16 4 C18 4 18 7 16 7 M6 7 H16 M8 7 V18 M11 7 V18 M14 7 V18 M6 18 H16 M5 20 H17',
      ),
    },
  },
};

export default parts;
