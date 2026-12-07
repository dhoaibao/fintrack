import { describe, expect, it } from 'vitest';
import { checkLabelFile, MAX_LISTED, type Issue } from './label-file.ts';

const EXAMPLE = `# Tập đánh giá nhập nhanh — không đưa vào git
hôm nay: 2026-11-29
ví: Tiền mặt, MoMo, VCB
chi: Ăn uống, Cà phê, Di chuyển, Hóa đơn, Mua sắm, Giải trí, Sức khỏe, Học tập, Khác
thu: Lương, Thưởng, Thu nhập khác

> cf 35k
= 35k | Cà phê

> grab 52k momo, cơm tấm 45k
= 52k | Di chuyển | MoMo
= 45k | Ăn uống

> lẩu 420k chia 4
= 420k/4 | Ăn uống

> hôm qua đổ xăng 80k vcb
= 80k | Di chuyển | VCB | -1

> trà sữa 70k, gửi xe 5k hôm 25/11
= 70k | Ăn uống
= 5k | Di chuyển | | 2026-11-25

> lương tháng 11 15tr vcb
= 15tr | Lương | VCB

> mua sách 120k, thưởng cuối năm 2tr
= 120k | Học tập
= 2tr | Thưởng

> cf 30k, nhớ gọi mẹ
= 30k | Cà phê
= x
`;

const HEADER = [
  'hôm nay: 2026-11-29',
  'ví: Tiền mặt, MoMo',
  'chi: Cà phê, Khác',
  'thu: Lương',
];
/** The line number of the first line after the header and one input. */
const LABEL_LINE = HEADER.length + 2;

const lines = (...rest: string[]) => [...HEADER, ...rest].join('\n');
const short = ({ line, field, reason }: Issue) =>
  `${line}: ${field}: ${reason}`;

/** The issues of one label under a good input. */
const ofLabel = (label: string) =>
  checkLabelFile(lines('> cf 35k', label)).issues.map(short);

describe('a good file (AC-1)', () => {
  it('has no issue and counts what is in it', () => {
    expect(checkLabelFile(EXAMPLE)).toEqual({
      issues: [],
      errors: 0,
      warnings: 0,
      entries: 8,
      items: 11,
      notTransactions: 1,
      heldOut: 2,
      leftOut: 0,
    });
  });

  it('may be unfinished, and may say how many transfers it left out', () => {
    expect(checkLabelFile(lines('bỏ qua: 3'))).toMatchObject({
      errors: 0,
      warnings: 0,
      entries: 0,
      heldOut: 0,
      leftOut: 3,
    });
  });

  it.each([
    '= 35000 | Cà phê',
    '= 1.250.000 | Cà phê',
    '= 35K | Cà phê',
    '= 15tr | Cà phê',
    '= 999999999999999 | Cà phê',
    '= 420k/4 | Cà phê',
    '= 420k / 100 | Cà phê',
    '= 100/100 | Cà phê',
    '= 35k | cà PHÊ | momo | -9999',
    '= 35k | Cà phê | | 2024-02-29',
    '= 35k | Lương |',
    '= X',
  ])('takes the label %s', (label) => {
    expect(ofLabel(label)).toEqual([]);
  });
});

describe('the rules of a label (AC-2)', () => {
  it.each([
    ['= 35k | Cafe', 'danh mục: không có trong chi hoặc thu'],
    ['= 35k', 'danh mục: còn thiếu'],
    ['= 35k | ', 'danh mục: còn thiếu'],
    ['= 35k | Cà phê | VCB', 'ví: không có trong dòng ví:'],
    ['= | Cà phê', 'số tiền: còn thiếu'],
    ['= 0 | Cà phê', 'số tiền: không đúng cách ghi, hoặc quá lớn'],
    ['= 035k | Cà phê', 'số tiền: không đúng cách ghi, hoặc quá lớn'],
    ['= 1tr2 | Cà phê', 'số tiền: không đúng cách ghi, hoặc quá lớn'],
    ['= 1,2tr | Cà phê', 'số tiền: không đúng cách ghi, hoặc quá lớn'],
    ['= 1.250tr | Cà phê', 'số tiền: không đúng cách ghi, hoặc quá lớn'],
    ['= 35 k | Cà phê', 'số tiền: không đúng cách ghi, hoặc quá lớn'],
    ['= 35kđ | Cà phê', 'số tiền: không đúng cách ghi, hoặc quá lớn'],
    ['= -35k | Cà phê', 'số tiền: không đúng cách ghi, hoặc quá lớn'],
    [
      '= 1000000000000000 | Cà phê',
      'số tiền: không đúng cách ghi, hoặc quá lớn',
    ],
    ['= 1000000000tr | Cà phê', 'số tiền: không đúng cách ghi, hoặc quá lớn'],
    ['= 420k/1 | Cà phê', 'phần chia: số người phải từ 2 đến 100'],
    ['= 420k/101 | Cà phê', 'phần chia: số người phải từ 2 đến 100'],
    ['= 420k/ | Cà phê', 'phần chia: số người phải từ 2 đến 100'],
    ['= 420k/4/2 | Cà phê', 'phần chia: số người phải từ 2 đến 100'],
    ['= 3/4 | Cà phê', 'phần chia: phần của mỗi người bằng 0'],
    ['= 420k/4 | Lương', 'phần chia: chỉ khoản chi mới chia được'],
    ['= 35k | Cà phê | | hôm qua', 'ngày: phải là -N hoặc ngày YYYY-MM-DD'],
    ['= 35k | Cà phê | | -0', 'ngày: phải là -N hoặc ngày YYYY-MM-DD'],
    ['= 35k | Cà phê | | -10000', 'ngày: phải là -N hoặc ngày YYYY-MM-DD'],
    ['= 35k | Cà phê | | 2026-02-29', 'ngày: phải là -N hoặc ngày YYYY-MM-DD'],
    ['= 35k | Cà phê | | 0000-01-01', 'ngày: phải là -N hoặc ngày YYYY-MM-DD'],
    ['= 35k | Cà phê | | | x', 'dòng: nhiều hơn 4 mục'],
    ['= x | Cà phê', 'dòng: x phải đứng một mình'],
  ])('refuses %s', (label, issue) => {
    expect(ofLabel(label)).toEqual([`${LABEL_LINE}: ${issue}`]);
  });

  it('names every broken field of a line', () => {
    expect(ofLabel('= 1,2tr | Cafe | VCB | mai')).toHaveLength(4);
  });

  it('refuses a label before any input, and an input without a label', () => {
    expect(checkLabelFile(lines('= 35k | Cà phê')).issues.map(short)).toEqual([
      '5: dòng: dòng = phải đứng sau một dòng >',
    ]);
    expect(
      checkLabelFile(
        lines('> cf 35k', '> cf 30k', '= 30k | Cà phê'),
      ).issues.map(short),
    ).toEqual(['5: câu: chưa có dòng = nào']);
  });
});

describe('inputs and the header (AC-3)', () => {
  const label = '= 35k | Cà phê';

  it.each([
    ['> ', 'câu trống'],
    [`> ${'a'.repeat(501)}`, 'dài hơn 500 ký tự'],
    [`> ${'a,'.repeat(21)}`, 'nhiều hơn 20 khoản'],
    ['> , ,', 'không có khoản nào'],
    ['> cf\u00003', 'có ký tự không lưu được'],
  ])('refuses the input %j', (input, reason) => {
    expect(checkLabelFile(lines(input, label)).issues.map(short)).toEqual([
      `5: câu: ${reason}`,
    ]);
  });

  it('takes an input of 500 characters and 20 pieces', () => {
    const input = `> ${'a,'.repeat(19)}${'b'.repeat(500 - 38)}`;
    const report = checkLabelFile(
      lines(input, ...Array<string>(20).fill(label)),
    );

    expect(report).toMatchObject({ errors: 0, warnings: 0, items: 20 });
  });

  it('warns when the labels are not one for each piece', () => {
    const report = checkLabelFile(
      lines('> cf 35k và bánh mì 20k', label, label),
    );

    expect(report).toMatchObject({ errors: 0, warnings: 1 });
    expect(report.issues).toEqual([
      {
        line: 5,
        field: 'câu',
        reason: '2 dòng = cho 1 phần, sẽ tính sai số khoản',
        warning: true,
      },
    ]);
  });

  it('keeps a comma between digits inside one piece', () => {
    expect(checkLabelFile(lines('> lẩu 1,2tr', label)).warnings).toBe(0);
  });

  it('warns about an input that is there twice', () => {
    const report = checkLabelFile(
      lines('> Cà phê 35k', label, '> cà PHÊ 35k'.normalize('NFD'), label),
    );

    expect(report).toMatchObject({ errors: 0, warnings: 1 });
    expect(report.issues.map(short)).toEqual([
      '7: câu: trùng với câu ở dòng 5',
    ]);
  });

  it.each(['hôm nay', 'ví', 'chi'])('needs the line %s:', (key) => {
    const header = HEADER.filter((line) => !line.startsWith(`${key}:`));
    const report = checkLabelFile([...header, '> cf 35k', '= 35k'].join('\n'));

    expect(report.issues.map(short)).toContain(
      `1: đầu file: thiếu dòng ${key}:`,
    );
  });

  it('does not check names against a list that is not there', () => {
    const report = checkLabelFile(
      ['hôm nay: 2026-11-29', '> cf 35k', '= 35k | Gì đó | Ví nào'].join('\n'),
    );

    expect(report.issues.map(short)).toEqual([
      '1: đầu file: thiếu dòng ví:',
      '1: đầu file: thiếu dòng chi:',
    ]);
  });

  it('asks for the header of a file without entries', () => {
    expect(checkLabelFile('').errors).toBe(3);
  });

  it.each([
    ['tag: a', 'dòng: không nhận ra dòng này'],
    ['cf 35k', 'dòng: không nhận ra dòng này'],
    ['chi: Khác', 'đầu file: lặp dòng chi:'],
    ['bỏ qua: hai', 'đầu file: bỏ qua: phải là số câu, từ 0'],
    ['ví: MoMo', 'đầu file: lặp dòng ví:'],
  ])('refuses the header line %s', (line, issue) => {
    expect(checkLabelFile(lines(line)).issues.map(short)).toEqual([
      `5: ${issue}`,
    ]);
  });

  it('refuses a date that is not one', () => {
    expect(checkLabelFile('hôm nay: 29/11/2026').issues.map(short)).toContain(
      '1: đầu file: hôm nay: phải là ngày YYYY-MM-DD',
    );
  });

  it('refuses a header line after the first entry', () => {
    const report = checkLabelFile(lines('> cf 35k', label, 'bỏ qua: 1'));

    expect(report.leftOut).toBe(0);
    expect(report.issues.map(short)).toEqual([
      '7: đầu file: dòng bỏ qua: phải đứng trước câu đầu tiên',
    ]);
  });

  it.each([
    ['ví: MoMo, , VCB', 'ví: có tên để trống'],
    ['ví: MoMo, VCB,', 'ví: có tên để trống'],
    ['ví: MoMo, momo', 'ví: có tên bị lặp'],
    ['ví: Mo|Mo', 'ví: tên không được có dấu |'],
    [`ví: ${'a'.repeat(101)}`, 'ví: tên dài hơn 100 ký tự'],
    ['chi: Khác, khác', 'danh mục: có tên bị lặp'],
  ])('refuses the list %s', (list, issue) => {
    const key = list.slice(0, list.indexOf(':') + 1);
    const header = HEADER.map((line) => (line.startsWith(key) ? list : line));

    expect(checkLabelFile(header.join('\n')).issues.map(short)).toEqual([
      expect.stringContaining(issue),
    ]);
  });
});

describe('the forms a file can come in (AC-4)', () => {
  const good = lines('> cf 35k', '= 35k | Cà phê');

  it.each([
    ['a BOM', `${String.fromCharCode(0xfeff)}${good}`],
    ['CRLF ends', good.replaceAll('\n', '\r\n')],
    ['lone CR ends', good.replaceAll('\n', '\r')],
    ['tabs', good.replaceAll(' | ', '\t|\t').replace('= ', '\t=\t')],
    ['NFD typing', good.normalize('NFD')],
    ['a header in capitals', good.replace('hôm nay', 'HÔM NAY')],
    ['an indented line', good.replace('> ', '   > ')],
  ])('reads a file with %s', (_form, text) => {
    expect(checkLabelFile(text)).toMatchObject({
      errors: 0,
      warnings: 0,
      entries: 1,
      items: 1,
    });
  });

  it('matches NFD names with NFC lists', () => {
    expect(ofLabel('= 35k | Cà phê | Tiền mặt'.normalize('NFD'))).toEqual([]);
  });

  it('allows a slash in a name', () => {
    const report = checkLabelFile(
      [
        'hôm nay: 2026-11-29',
        'ví: VCB/thẻ',
        'chi: Điện/nước',
        '> điện 200k',
        '= 200k/2 | Điện/nước | VCB/thẻ',
      ].join('\n'),
    );

    expect(report.errors).toBe(0);
  });

  describe('a name that is in both chi and thu', () => {
    const both = (label: string) =>
      checkLabelFile(
        [
          'hôm nay: 2026-11-29',
          'ví: MoMo',
          'chi: Khác',
          'thu: Khác, Lương',
          '> cf 35k',
          label,
        ].join('\n'),
      ).issues.map(short);

    it('needs a sign', () => {
      expect(both('= 35k | Khác')).toEqual([
        '6: danh mục: có ở cả chi và thu: ghi -Tên (chi) hoặc +Tên (thu)',
      ]);
    });

    it('is of the kind that the sign says', () => {
      expect(both('= 420k/4 | -Khác')).toEqual([]);
      expect(both('= 420k/4 | + khác')).toEqual([
        '6: phần chia: chỉ khoản chi mới chia được',
      ]);
    });

    it('takes a right sign on any name, and no wrong one', () => {
      expect(both('= 35k | +Lương')).toEqual([]);
      expect(both('= 35k | -Lương')).toEqual([
        '6: danh mục: không có trong chi hoặc thu',
      ]);
    });
  });
});

describe('a hostile file of 1 MiB (AC-5)', () => {
  const MIB = 1024 * 1024;
  const fill = (unit: string) => unit.repeat(Math.floor(MIB / unit.length));
  // Marks of two classes in turn, which NFC has to put in order.
  const marks = fill(String.fromCharCode(0x301, 0x323));

  it.each([
    ['one line of pipes', lines('> a', `= ${fill('|')}`)],
    ['a line of pipes without a sign', lines(fill('|'))],
    ['short label lines', lines('> a', fill('=\n'))],
    ['inputs of commas', lines(fill(`> ${','.repeat(500)}\n`))],
    ['inputs that repeat', lines(fill('> a\n= x\n'))],
    ['long amounts', lines('> a', fill(`= ${'9'.repeat(30)}|Khác\n`))],
    ['a list of commas', `ví: ${fill(',')}`],
    ['a list of many names', `ví: ${fill('a,b,c,d,')}`],
    ['marks as an input', lines(`> ${marks}`)],
    ['marks as a name', `chi: ${marks}`],
    ['marks as a key', `${marks}: a`],
    ['marks as a label', lines('> a', `= 1|${marks}|${marks}|${marks}`)],
    ['spaces', lines(`> ${fill(' ')}a`)],
  ])(
    'is read in time: %s',
    (_shape, text) => {
      const startedAt = performance.now();
      const report = checkLabelFile(text);

      // A read that grows with the square of 1 MiB takes minutes, so this
      // bound still catches one, and leaves room for a machine that runs every
      // package's tests at once.
      expect(performance.now() - startedAt).toBeLessThan(6000);
      expect(report.issues.length).toBeLessThanOrEqual(MAX_LISTED);
    },
    15_000,
  );

  it('lists 50 issues and counts all of them', () => {
    const report = checkLabelFile(
      lines('> a', ...Array<string>(80).fill('= 35k | Cafe')),
    );

    expect(report.issues).toHaveLength(MAX_LISTED);
    expect(report.errors).toBe(80);
  });

  it('keeps an error on the list however many warnings there are', () => {
    const repeated = Array.from({ length: 60 }, () => ['> a', '= x']).flat();
    const report = checkLabelFile(lines(...repeated, '> b', '= y'));

    expect(report.warnings).toBe(59);
    expect(report.issues).toHaveLength(MAX_LISTED);
    expect(report.issues.filter(({ warning }) => !warning)).not.toEqual([]);
  });
});
