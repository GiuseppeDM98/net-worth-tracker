/** Orbita's parts (DESIGN.md → The Costume Rule): a planet with a tilted ring on every page, the bar on the Panoramica. */
import { ResourceBar } from '@/components/dashboard/overview/ResourceBar';
import { COSTUME_PAINT, type CostumeParts } from '@/lib/constants/themeCostume';

const parts: CostumeParts = {
  emblems: {
    hand: { strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round' },
    fallback: {
      viewBox: '0 0 22 22',
      body: (
        <>
          <circle cx={11} cy={11} r={5} stroke={COSTUME_PAINT.primary} />
          <ellipse cx={11} cy={11} rx={10} ry={3.6} transform="rotate(-24 11 11)" stroke={COSTUME_PAINT.accent} strokeWidth={1.3} />
        </>
      ),
    },
    pages: {},
  },
  piece: ResourceBar,
};

export default parts;
