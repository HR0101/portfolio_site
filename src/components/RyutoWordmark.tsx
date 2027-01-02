// 駅名標を思わせる太い縦画と丸いふところ。R の脚と y の払いを同じ傾きで描く。
const bowl = 'M30 18C40 18 47 22 51 29V19H63V76H51V66C47 73 40 77 30 77C14 77 3 65 3 47.5S14 18 30 18ZM33 29C22 29 16 37 16 47.5S22 66 33 66S51 58 51 47.5S44 29 33 29Z';

// 元の 1 枚（幅 555）から，名と姓の範囲だけを切り出す．狭い画面で 2 行にするために分けて置く
const PART_VIEW_BOX = { first: '0 0 290 98', last: '317 0 238 98' } as const;

export function RyutoWordmark({ part }: { part: keyof typeof PART_VIEW_BOX }) {
  return (
    <svg viewBox={PART_VIEW_BOX[part]} fill="currentColor" fillRule="evenodd" aria-hidden="true" focusable="false">
      {part === 'first' ? <FirstName /> : <LastName />}
    </svg>
  );
}

function FirstName() {
  return (
    <>
      <path d="M1 76V1H34C51 1 61 10 61 25C61 37 54 45 43 48L62 76H46L28 49H14V76ZM14 13V37H33C42 37 48 33 48 25S42 13 33 13Z" />
      <path d="M62 19H76L92 61L107 19H121L96 84Q91 97 77 97H68V86H77Q83 86 85 80L86 76Z" />
      <path d="M125 19H138V52Q138 66 151 66C161 66 167 59 167 48V19H180V76H168V67Q162 77 148 77Q125 77 125 53Z" />
      <path d="M195 4H208V19H225V30H208V59Q208 65 215 65H225V76H212Q195 76 195 60V30H185V19H195Z" />
      <path d="M259 18A30 29.5 0 1 1 259 77A30 29.5 0 1 1 259 18M259 29A17 18.5 0 1 0 259 66A17 18.5 0 1 0 259 29" />
    </>
  );
}

function LastName() {
  return (
    <>
      <path d="M317 1H330V32H367V1H380V76H367V44H330V76H317Z" />
      <path d={bowl} style={{ translate: '385px' }} />
      <path d="M457 76V19H469V31Q474 19 488 19H493V32H486Q470 32 470 50V76Z" />
      <path d={bowl} style={{ translate: '490px' }} />
    </>
  );
}
