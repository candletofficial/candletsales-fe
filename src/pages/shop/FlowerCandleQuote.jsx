import { useMemo, useState } from 'react';

const ZALO_URL = 'https://zalo.me/0328624761';

const FLOWER_MODELS = [
  {
    id: 'peony-bud',
    code: '01 / PEONY BUD',
    name: 'Mẫu đơn 1 – Dáng e ấp',
    shortName: 'Mẫu đơn 1',
    size: '3,6 × 3,6 × 2,8 cm',
    weight: '20 g',
    colors: [
      { name: 'Hồng', hex: '#E49EB0' },
      { name: 'Trắng', hex: '#FFFFFF' },
    ],
    image: '/quotes/flower-candles/flower-1.png',
    prices: {
      noStick: { retail: 25000, t10: 19000, t30: 17000, t100: 15000 },
      withStick: { retail: 26000, t10: 20000, t30: 18000, t100: 16000 },
    },
  },
  {
    id: 'peony-bloom',
    code: '02 / PEONY BLOOM',
    name: 'Mẫu đơn 2 – Dáng bung nở',
    shortName: 'Mẫu đơn 2',
    size: '6 × 6 × 2,5 cm',
    weight: '30 g',
    colors: [
      { name: 'Hồng', hex: '#DF8FA3' },
      { name: 'Hồng nhạt', hex: '#F5CBD5' },
      { name: 'Trắng', hex: '#FFFFFF' },
    ],
    image: '/quotes/flower-candles/flower-3.png',
    prices: {
      noStick: { retail: 29000, t10: 23000, t30: 21000, t100: 19000 },
      withStick: { retail: 30000, t10: 24000, t30: 22000, t100: 20000 },
    },
  },
  {
    id: 'tulip-bud',
    code: '03 / TULIP BUD',
    name: 'Hoa tulip',
    shortName: 'Hoa tulip',
    size: '3,7 × 3,7 × 4,5 cm',
    weight: '25 g',
    colors: [
      { name: 'Hồng', hex: '#E7A0B2' },
      { name: 'Trắng', hex: '#FFFFFF' },
      { name: 'Cam', hex: '#F39B59' },
      { name: 'Vàng', hex: '#F6D165' },
    ],
    image: '/quotes/flower-candles/flower-2.png',
    prices: {
      noStick: { retail: 25000, t10: 19000, t30: 17000, t100: 15000 },
      withStick: { retail: 26000, t10: 20000, t30: 18000, t100: 16000 },
    },
  },
  {
    id: 'daisy',
    code: '04 / DAISY',
    name: 'Hoa cúc',
    shortName: 'Hoa cúc',
    size: '5,5 × 5,5 × 1,3 cm',
    weight: '16 g',
    colors: [
      { name: 'Hồng phối trắng', hex: '#E59DB0' },
      { name: 'Trắng phối hồng', hex: '#FFFFFF' },
    ],
    image: '/quotes/flower-candles/flower-4.png',
    prices: {
      noStick: { retail: 22000, t10: 16000, t30: 14000, t100: 12000 },
      withStick: { retail: 23000, t10: 17000, t30: 15000, t100: 13000 },
    },
  },
  {
    id: 'rose',
    code: '05 / ROSE',
    name: 'Hoa hồng',
    shortName: 'Hoa hồng',
    size: '4 × 4 × 3 cm',
    weight: '22 g',
    colors: [
      { name: 'Hồng', hex: '#E49EB0' },
      { name: 'Trắng', hex: '#FFFFFF' },
      { name: 'Cam', hex: '#F3A060' },
    ],
    image: '/quotes/flower-candles/flower-5.png',
    prices: {
      noStick: { retail: 25000, t10: 19000, t30: 17000, t100: 15000 },
      withStick: { retail: 26000, t10: 20000, t30: 18000, t100: 16000 },
    },
  },
];

const QUICK_QTYS = [1, 10, 30, 50, 100, 200];

const TERMS = [
  'Giá sỉ từ 10 bông; các mốc số lượng tính theo đơn hàng.',
  'Giá tính theo từng bông nến, không bao gồm gói bó hoa, hộp, túi quà, phụ kiện trang trí và phí vận chuyển.',
  'Màu sắc, mùi hương, thời gian sản xuất và giao hàng xác nhận khi đặt.',
  'Thuế (nếu có) và điều kiện thanh toán xác nhận khi chốt đơn.',
];

const formatVnd = (n) => `${Math.round(Number(n) || 0).toLocaleString('vi-VN')}đ`;
const formatNumber = (n) => Math.round(Number(n) || 0).toLocaleString('vi-VN');

function Eyebrow({ children }) {
  return (
    <p className="flex items-center gap-2.5 text-[10px] font-black uppercase tracking-[.22em] text-[#8E2B42]">
      <span className="h-px w-7 bg-[#B4536A]" />
      {children}
    </p>
  );
}

export default function FlowerCandleQuote() {
  const [selectedModelId, setSelectedModelId] = useState(FLOWER_MODELS[0].id);
  const [variant, setVariant] = useState('noStick'); // 'noStick' | 'withStick'
  const [tableFilter, setTableFilter] = useState('all'); // 'all' | 'noStick' | 'withStick'
  const [calcQty, setCalcQty] = useState(30);

  const estimate = useMemo(() => {
    const model = FLOWER_MODELS.find((m) => m.id === selectedModelId) || FLOWER_MODELS[0];
    const qty = Math.max(1, Math.trunc(Number(calcQty) || 1));
    const table = model.prices[variant];
    let unitPrice = table.retail;
    let tierLabel = 'Giá bán lẻ';
    if (qty >= 100) { unitPrice = table.t100; tierLabel = 'Mốc sỉ 100+ bông'; }
    else if (qty >= 30) { unitPrice = table.t30; tierLabel = 'Mốc sỉ 30–99 bông'; }
    else if (qty >= 10) { unitPrice = table.t10; tierLabel = 'Mốc sỉ 10–29 bông'; }
    return { model, qty, unitPrice, tierLabel, total: qty * unitPrice };
  }, [selectedModelId, variant, calcQty]);

  const jumpToCalculator = (modelId) => {
    setSelectedModelId(modelId);
    const el = document.getElementById('calculator');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <main className="overflow-hidden bg-[#FDF9F6] text-[#2A1C1F]">
      {/* Hero Editorial — tông kem hồng dịu & rượu vang tinh tế đúng bộ Flower Candle Collection */}
      <section className="relative isolate overflow-hidden border-b border-[#EDDDE0] bg-gradient-to-b from-[#FAF0F2] via-[#FDF9F6] to-white">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 -top-24 h-[28rem] w-[28rem] rounded-full opacity-75 blur-3xl"
          style={{ background: 'radial-gradient(circle, rgba(190, 75, 102, 0.16) 0%, transparent 70%)' }}
        />

        <div className="mx-auto max-w-7xl px-5 py-12 sm:px-8 sm:py-16">
          <div className="max-w-3xl">
            <Eyebrow>Flower Candle Collection</Eyebrow>
            <h1 className="mt-4 font-serif-display text-4xl font-normal leading-[1.06] tracking-[-.02em] text-[#5B1726] sm:text-6xl">
              Báo giá nến thơm tạo hình hoa
            </h1>
            <p className="mt-4 max-w-2xl text-sm leading-7 text-[#6E565B] sm:text-base">
              Năm thiết kế hoa thủ công tỉ mỉ với hai phân loại <strong className="text-[#5B1726]">Không que</strong> và <strong className="text-[#5B1726]">Kèm que</strong>. Giá sỉ ưu đãi từ 10 bông — mức giá tốt nhất chỉ từ <strong className="text-[#8E2B42]">12.000đ / bông</strong>.
            </p>
            <div className="mt-7 flex flex-col gap-3 sm:flex-row">
              <a
                href="#pricing"
                className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-[#6E1E30] px-7 text-xs font-black uppercase tracking-wider text-white shadow-sm transition hover:-translate-y-0.5 hover:bg-[#541423]"
              >
                Xem bảng giá sỉ &amp; lẻ <i className="ph-bold ph-arrow-down" />
              </a>
              <a
                href={ZALO_URL}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-12 items-center justify-center gap-2 rounded-full border border-[#6E1E30]/25 bg-white px-6 text-xs font-bold uppercase tracking-wider text-[#6E1E30] transition hover:border-[#6E1E30] hover:bg-[#FAF0F2]"
              >
                <i className="ph-bold ph-chat-circle-dots text-lg" />
                Đặt hàng qua Zalo
              </a>
            </div>
          </div>

          {/* Lookbook strip 5 mẫu hoa ngay trong Hero */}
          <div className="mt-10 grid grid-cols-2 gap-3 sm:grid-cols-5 sm:gap-4">
            {FLOWER_MODELS.map((model, idx) => (
              <a
                key={model.id}
                href={`#${model.id}`}
                className="group overflow-hidden rounded-2xl border border-[#ECDCE0] bg-white p-1.5 shadow-2xs transition hover:-translate-y-1 hover:border-[#8E2B42]/40 hover:shadow-md"
              >
                <div className="relative aspect-square overflow-hidden rounded-xl bg-[#FDF9F6]">
                  <img
                    src={model.image}
                    alt={model.name}
                    className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                  />
                  <span className="absolute left-2 top-2 rounded-full bg-white/90 px-2 py-0.5 text-[10px] font-black text-[#6E1E30] backdrop-blur-xs">
                    0{idx + 1}
                  </span>
                </div>
                <div className="px-1.5 pt-2 pb-1">
                  <p className="truncate text-xs font-extrabold text-[#2A1C1F]">{model.shortName}</p>
                  <p className="text-[10.5px] font-bold text-[#8E2B42]">Từ {formatVnd(model.prices.noStick.t100)}</p>
                </div>
              </a>
            ))}
          </div>
        </div>
      </section>

      {/* Điều hướng nội bộ */}
      <nav className="sticky top-0 z-30 border-b border-[#EDDDE0] bg-[#FDF9F6]/95 backdrop-blur" aria-label="Điều hướng báo giá nến hoa">
        <div className="no-scrollbar mx-auto flex max-w-7xl gap-2 overflow-x-auto px-4 py-2.5 sm:px-8">
          {[
            ['Danh mục 5 mẫu', '#catalogue'],
            ['Bảng giá sỉ & lẻ', '#pricing'],
            ['Tính nhẩm nhanh', '#calculator'],
            ['Thông tin áp dụng', '#terms'],
          ].map(([label, href], idx) => (
            <a key={href} href={href} className="flex shrink-0 items-center gap-2 rounded-full px-4 py-1.5 text-[10.5px] font-black uppercase tracking-wider text-[#5B1726] transition hover:bg-white">
              <span className="text-[#A84058]">0{idx + 1}</span>
              {label}
            </a>
          ))}
        </div>
      </nav>

      {/* 1. Danh mục 5 mẫu nến hoa — Layout editorial chi tiết */}
      <section id="catalogue" className="scroll-mt-20 bg-white px-5 py-14 sm:px-8 sm:py-20">
        <div className="mx-auto max-w-7xl">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <Eyebrow>Danh mục sản phẩm</Eyebrow>
              <h2 className="mt-3 font-serif-display text-3xl font-normal text-[#5B1726] sm:text-5xl">
                Năm thiết kế, hai phân loại
              </h2>
            </div>
            <p className="max-w-sm text-xs leading-6 text-[#7A6167]">
              Hình ảnh minh họa mẫu; màu bán theo danh sách ghi trên từng sản phẩm và xác nhận khi đặt.
            </p>
          </div>

          <div className="mt-10 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {FLOWER_MODELS.map((model) => (
              <article
                id={model.id}
                key={model.id}
                className="scroll-mt-24 group flex flex-col overflow-hidden rounded-[24px] border border-[#EEDEE2] bg-[#FDF9F6] transition hover:border-[#8E2B42]/45 hover:shadow-lg"
              >
                <div className="relative aspect-square overflow-hidden bg-white">
                  <img
                    src={model.image}
                    alt={model.name}
                    className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]"
                  />
                  <span className="absolute right-3 top-3 rounded-full bg-[#5B1726]/90 px-3 py-1 text-[10.5px] font-bold text-white backdrop-blur-xs">
                    Sỉ từ {formatVnd(model.prices.noStick.t100)}
                  </span>
                </div>

                <div className="flex flex-1 flex-col p-5">
                  <p className="text-[10px] font-black uppercase tracking-[.18em] text-[#A84058]">
                    {model.code}
                  </p>
                  <h3 className="mt-1 font-serif-display text-2xl font-normal text-[#2A1C1F]">{model.name}</h3>

                  <div className="mt-3 flex flex-wrap gap-2 text-[11px] font-semibold text-[#5E484D]">
                    <span className="rounded-lg bg-white px-2.5 py-1 border border-[#EEDEE2]">{model.size}</span>
                    <span className="rounded-lg bg-white px-2.5 py-1 border border-[#EEDEE2]">{model.weight}</span>
                  </div>

                  <div className="mt-4 border-t border-[#EEDEE2] pt-3.5">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-[#8C7278]">Màu có sẵn</p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {model.colors.map((c) => (
                        <span
                          key={c.name}
                          className="inline-flex items-center gap-1.5 rounded-full border border-[#EEDEE2] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#3C2B2F]"
                        >
                          <span style={{ backgroundColor: c.hex }} className="size-3 rounded-full border border-stone-300" />
                          {c.name}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="mt-auto flex items-center justify-between gap-2 pt-5">
                    <span className="text-[11px] font-semibold text-[#7A6167]">Không que / Kèm que</span>
                    <button
                      type="button"
                      onClick={() => jumpToCalculator(model.id)}
                      className="inline-flex items-center gap-1 rounded-full bg-white border border-[#8E2B42]/30 px-3.5 py-1.5 text-[11px] font-bold text-[#6E1E30] transition hover:bg-[#6E1E30] hover:text-white cursor-pointer"
                    >
                      Tính giá mẫu này
                      <i className="ph-bold ph-arrow-right text-xs" />
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* 2. Bảng giá bán lẻ & bán sỉ */}
      <section id="pricing" className="scroll-mt-20 border-y border-[#EDDDE0] bg-[#FDF9F6] px-5 py-14 sm:px-8 sm:py-20">
        <div className="mx-auto max-w-7xl space-y-8">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <Eyebrow>Bảng giá chi tiết</Eyebrow>
              <h2 className="mt-3 font-serif-display text-3xl font-normal text-[#5B1726] sm:text-5xl">
                Bảng giá bán lẻ &amp; bán sỉ
              </h2>
              <p className="mt-1.5 text-xs text-[#7A6167]">Đơn vị: VNĐ / bông • Mức giá xác nhận khi đặt hàng</p>
            </div>

            {/* Lọc nhanh phân loại bảng giá */}
            <div className="inline-flex self-start rounded-xl border border-[#E6D5D9] bg-white p-1">
              {[
                { val: 'all', label: 'Tất cả' },
                { val: 'noStick', label: 'Không que' },
                { val: 'withStick', label: 'Kèm que' },
              ].map((tab) => (
                <button
                  key={tab.val}
                  type="button"
                  onClick={() => setTableFilter(tab.val)}
                  className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition cursor-pointer ${
                    tableFilter === tab.val ? 'bg-[#6E1E30] text-white' : 'text-[#5E484D] hover:bg-[#FAF0F2]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-hidden rounded-3xl border border-[#E6D5D9] bg-white shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[600px] border-collapse text-left">
                <thead>
                  <tr className="bg-[#6E1E30] text-[11px] font-black uppercase tracking-wider text-white">
                    <th className="px-5 py-4">Sản phẩm</th>
                    <th className="px-4 py-4">Phân loại</th>
                    <th className="px-4 py-4 text-right">Bán lẻ</th>
                    <th className="px-4 py-4 text-right">10–29 bông</th>
                    <th className="px-4 py-4 text-right">30–99 bông</th>
                    <th className="px-5 py-4 text-right bg-[#541423]">100+ bông</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0E3E6] text-xs sm:text-sm">
                  {FLOWER_MODELS.flatMap((model, idx) => {
                    const rowBg = idx % 2 === 1 ? 'bg-[#FDF8F6]' : 'bg-white';
                    const variants = tableFilter === 'all'
                      ? [{ key: 'noStick', label: 'Không que' }, { key: 'withStick', label: 'Kèm que' }]
                      : tableFilter === 'noStick'
                        ? [{ key: 'noStick', label: 'Không que' }]
                        : [{ key: 'withStick', label: 'Kèm que' }];

                    return variants.map((v, vIdx) => (
                      <tr key={`${model.id}-${v.key}`} className={rowBg}>
                        {vIdx === 0 && (
                          <td rowSpan={variants.length} className="border-r border-[#F0E3E6] px-5 py-3.5 align-middle font-black text-[#2A1C1F]">
                            {model.shortName}
                            <span className="mt-0.5 block text-[10.5px] font-medium text-[#8C7278]">{model.weight}</span>
                          </td>
                        )}
                        <td className="px-4 py-3.5 font-medium text-[#4D3B3F]">{v.label}</td>
                        <td className="px-4 py-3.5 text-right font-bold text-[#6E1E30]">{formatNumber(model.prices[v.key].retail)}</td>
                        <td className="px-4 py-3.5 text-right font-semibold text-[#2A1C1F]">{formatNumber(model.prices[v.key].t10)}</td>
                        <td className="px-4 py-3.5 text-right font-semibold text-[#2A1C1F]">{formatNumber(model.prices[v.key].t30)}</td>
                        <td className="bg-[#FAF0F2]/70 px-5 py-3.5 text-right font-black text-[#8E2B42]">
                          {formatNumber(model.prices[v.key].t100)}
                        </td>
                      </tr>
                    ));
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* 3. Bộ tính nhẩm nhanh trực quan */}
          <div id="calculator" className="scroll-mt-24 rounded-3xl border border-[#E6D5D9] bg-white p-6 shadow-sm sm:p-8">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="font-serif-display text-2xl text-[#5B1726]">Ước tính nhanh đơn hàng nến hoa</h3>
                <p className="mt-0.5 text-xs text-[#7A6167]">Chọn mẫu hoa, phân loại và số lượng để xem mức giá áp dụng.</p>
              </div>
              <span className="self-start rounded-full bg-[#FAF0F2] px-3.5 py-1 text-[11px] font-black text-[#8E2B42]">
                {estimate.tierLabel}
              </span>
            </div>

            {/* Chọn mẫu hoa dạng chip */}
            <div className="mt-5 flex flex-wrap gap-2">
              {FLOWER_MODELS.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setSelectedModelId(m.id)}
                  className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-bold transition cursor-pointer ${
                    selectedModelId === m.id
                      ? 'border-[#6E1E30] bg-[#6E1E30] text-white'
                      : 'border-[#E6D5D9] bg-[#FDF9F6] text-[#4D3B3F] hover:bg-[#FAF0F2]'
                  }`}
                >
                  <img src={m.image} alt="" className="size-5 rounded-full object-cover" />
                  <span>{m.shortName}</span>
                </button>
              ))}
            </div>

            <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4 lg:items-stretch">
              <div className="flex flex-col justify-center rounded-2xl border border-[#E6D5D9] bg-[#FDF9F6] p-3.5">
                <span className="mb-2 block text-[10px] font-black uppercase tracking-wider text-[#8C7278]">Phân loại</span>
                <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-white p-1 border border-[#EFE2E5]">
                  <button
                    type="button"
                    onClick={() => setVariant('noStick')}
                    className={`h-8 rounded-lg text-xs font-bold transition cursor-pointer ${variant === 'noStick' ? 'bg-[#6E1E30] text-white' : 'text-[#4D3B3F] hover:bg-[#FAF0F2]'}`}
                  >
                    Không que
                  </button>
                  <button
                    type="button"
                    onClick={() => setVariant('withStick')}
                    className={`h-8 rounded-lg text-xs font-bold transition cursor-pointer ${variant === 'withStick' ? 'bg-[#6E1E30] text-white' : 'text-[#4D3B3F] hover:bg-[#FAF0F2]'}`}
                  >
                    Kèm que
                  </button>
                </div>
              </div>

              <label className="flex flex-col justify-center rounded-2xl border border-[#E6D5D9] bg-[#FDF9F6] px-4 py-3">
                <span className="text-[10px] font-black uppercase tracking-wider text-[#8C7278]">Số lượng (bông)</span>
                <input
                  type="number"
                  min="1"
                  value={calcQty}
                  onChange={(e) => setCalcQty(e.target.value)}
                  className="mt-1 bg-transparent text-2xl font-black text-[#2A1C1F] outline-none"
                />
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {QUICK_QTYS.map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => setCalcQty(q)}
                      className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold cursor-pointer ${Number(calcQty) === q ? 'bg-[#6E1E30] text-white' : 'bg-white text-[#6E565B] border border-[#E6D5D9]'}`}
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </label>

              <div className="flex flex-col justify-center rounded-2xl border border-[#E6D5D9] bg-[#FDF9F6] px-4 py-3">
                <span className="text-[10px] font-black uppercase tracking-wider text-[#8C7278]">Đơn giá áp dụng</span>
                <p className="mt-1 text-2xl font-black text-[#8E2B42]">{formatVnd(estimate.unitPrice)}</p>
                <span className="text-[11px] font-semibold text-[#7A6167]">{estimate.model.shortName} · {variant === 'noStick' ? 'Không que' : 'Kèm que'}</span>
              </div>

              <div className="flex flex-col justify-center rounded-2xl bg-[#5B1726] px-5 py-3 text-white">
                <span className="text-[10px] font-black uppercase tracking-wider text-rose-200/80">Tổng tạm tính</span>
                <p className="mt-1 font-serif-display text-3xl font-bold text-amber-100">{formatVnd(estimate.total)}</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 4. Thông tin áp dụng & Đặt hàng */}
      <section id="terms" className="scroll-mt-20 bg-white px-5 py-14 sm:px-8 sm:py-20">
        <div className="mx-auto max-w-7xl grid gap-8 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <Eyebrow>Điều khoản &amp; lưu ý</Eyebrow>
            <h2 className="mt-3 font-serif-display text-3xl font-normal text-[#5B1726]">
              Thông tin áp dụng
            </h2>
            <ul className="mt-5 space-y-3 text-sm leading-7 text-[#6E565B]">
              {TERMS.map((line) => (
                <li key={line} className="flex items-start gap-2.5">
                  <i className="ph-fill ph-check-circle mt-1.5 shrink-0 text-base text-[#A84058]" />
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="lg:col-span-5">
            <div className="flex h-full flex-col justify-between rounded-3xl bg-[#5B1726] p-7 text-white sm:p-8">
              <div>
                <p className="text-[10px] font-black uppercase tracking-[.2em] text-rose-200/80">Đặt hàng &amp; báo giá theo yêu cầu</p>
                <h3 className="mt-2 font-serif-display text-2xl sm:text-3xl">Nhận xác nhận nhanh từ Candlet</h3>
                <p className="mt-3 text-xs leading-6 text-white/80 sm:text-sm">
                  Vui lòng cung cấp <strong>mẫu hoa, màu sắc, số lượng và phân loại</strong>. Candlet sẽ xác nhận chi phí và thời gian hoàn thiện đơn hàng.
                </p>
              </div>
              <div className="mt-6 flex flex-wrap gap-3">
                <a
                  href={ZALO_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-11 items-center gap-2 rounded-full bg-amber-100 px-6 text-xs font-black uppercase tracking-wider text-[#3A0E18] hover:bg-white transition"
                >
                  <i className="ph-bold ph-chat-circle-dots text-base" />
                  Nhắn Zalo đặt hàng
                </a>
                <a
                  href="tel:0328624761"
                  className="inline-flex h-11 items-center gap-2 rounded-full border border-white/25 px-5 text-xs font-bold text-white hover:bg-white/10 transition"
                >
                  <i className="ph-bold ph-phone-call text-base" />
                  032.862.4761
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
