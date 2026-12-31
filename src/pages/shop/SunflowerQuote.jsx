import { useMemo, useState } from 'react';

const ZALO_URL = 'https://zalo.me/0328624761';

const SPECS = [
  { label: 'Kích thước thẻ', value: '15 × 10 cm' },
  { label: 'Kích thước hoa', value: '5 × 5 cm' },
  { label: 'Khối lượng', value: '~18 g' },
  { label: 'Độ dày', value: '1,5 cm' },
  { label: 'Hương thơm', value: 'Hương hoa ấm áp', note: 'Có thể tùy chỉnh' },
  { label: 'Quy cách thùng', value: '~60 chiếc/thùng' },
];

const PRICE_TIERS = [
  { label: 'Bán lẻ (1–9 chiếc)', min: 1, max: 9, unitPrice: 34000, sampleTotal: 34000, retail: true },
  { label: '10–29 chiếc', min: 10, max: 29, unitPrice: 25000, sampleTotal: 250000 },
  { label: '30–49 chiếc', min: 30, max: 49, unitPrice: 22000, sampleTotal: 660000 },
  { label: '50–99 chiếc', min: 50, max: 99, unitPrice: 19000, sampleTotal: 950000 },
  { label: '100–199 chiếc', min: 100, max: 199, unitPrice: 17000, sampleTotal: 1700000 },
  { label: 'Từ 200 chiếc', min: 200, max: Infinity, unitPrice: 15000, sampleTotal: 3000000, best: true },
];

const QUICK_QTYS = [1, 10, 30, 50, 100, 200];

const PROCESS_STEPS = [
  { no: '01', title: 'Gửi yêu cầu', desc: 'Số lượng, mùi hương, mục đích sử dụng và thời điểm cần hàng.' },
  { no: '02', title: 'Thống nhất phương án', desc: 'Xác nhận mẫu, đơn giá, quy cách đóng gói và tiến độ.' },
  { no: '03', title: 'Xác nhận đơn hàng', desc: 'Thỏa thuận thanh toán và cung cấp thông tin giao nhận.' },
  { no: '04', title: 'Sản xuất & bàn giao', desc: 'Thống nhất lịch giao và kiểm tra sản phẩm khi nhận.' },
];

const USAGE_PLACES = [
  { title: 'Tủ quần áo', desc: 'Treo ở khoảng trống, tránh tiếp xúc trực tiếp với vải.' },
  { title: 'Phòng ngủ', desc: 'Treo ở góc phòng thoáng, tránh gần nguồn nhiệt.' },
  { title: 'Góc làm việc', desc: 'Trang trí cạnh kệ sách hoặc bàn làm việc.' },
  { title: 'Quà tặng', desc: 'Kết hợp thiệp chúc hoặc túi quà cho những dịp đặc biệt.' },
];

const formatVnd = (n) => `${Math.round(Number(n) || 0).toLocaleString('vi-VN')}đ`;

function Eyebrow({ children }) {
  return (
    <p className="flex items-center gap-2.5 text-[10px] font-black uppercase tracking-[.22em] text-[#9A6728]">
      <span className="h-px w-6 bg-[#C8964B]" />
      {children}
    </p>
  );
}

export default function SunflowerQuote() {
  const [calcQty, setCalcQty] = useState(50);

  const estimate = useMemo(() => {
    const qty = Math.max(1, Math.trunc(Number(calcQty) || 1));
    const tier = PRICE_TIERS.find((t) => qty >= t.min && qty <= t.max) || PRICE_TIERS[0];
    const cartons = qty >= 30 ? Math.ceil(qty / 60) : 0;
    const savingPct = Math.round(((34000 - tier.unitPrice) / 34000) * 100);
    return { qty, tier, total: qty * tier.unitPrice, cartons, savingPct };
  }, [calcQty]);

  return (
    <main className="bg-[#FAF7F2] text-[#2C201B]">
      {/* 1. Hero — Cân xứng 2 cột, ảnh đặt trực tiếp không bọc khung */}
      <section className="mx-auto max-w-6xl px-5 pt-10 pb-14 sm:px-8 sm:pt-14 sm:pb-20">
        <div className="grid items-center gap-10 lg:grid-cols-12 lg:gap-12">
          <div className="lg:col-span-6 space-y-6">
            <div>
              <Eyebrow>Sáp thơm treo phòng · Wholesale Collection</Eyebrow>
              <h1 className="mt-4 font-serif-display text-5xl font-normal leading-[1.03] tracking-[-.02em] text-[#2B1E18] sm:text-6xl lg:text-[68px]">
                Sunflower
              </h1>
              <p className="mt-3 font-serif-display text-xl italic text-[#7B5F47]">
                Một chút nắng, một chút hương thơm.
              </p>
              <p className="mt-4 max-w-md text-sm leading-7 text-[#5E4C42]">
                Hoa hướng dương nổi trên thẻ giấy. Món quà nhỏ mang sắc nắng, phù hợp làm quà tặng sự kiện, quà tri ân đối tác và trang trí không gian.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-4 border-y border-[#E3D6C1] py-5">
              <div>
                <p className="text-[10px] font-black uppercase tracking-[.2em] text-[#857063]">Giá bán lẻ</p>
                <div className="mt-1 flex items-baseline gap-1.5">
                  <span className="font-serif-display text-3xl font-bold text-[#2B1E18] sm:text-4xl">34.000đ</span>
                  <span className="text-xs font-medium text-[#6E5A4F]">/ chiếc</span>
                </div>
                <p className="mt-0.5 text-[11px] text-[#857063]">Từ 1–9 chiếc</p>
              </div>
              <div className="border-l border-[#E3D6C1] pl-4">
                <p className="text-[10px] font-black uppercase tracking-[.2em] text-[#9A6728]">Giá sỉ tốt nhất</p>
                <div className="mt-1 flex items-baseline gap-1.5">
                  <span className="font-serif-display text-3xl font-bold text-[#8F5A1B] sm:text-4xl">15.000đ</span>
                  <span className="text-xs font-medium text-[#6E5A4F]">/ chiếc</span>
                </div>
                <p className="mt-0.5 text-[11px] text-[#857063]">Từ 200 chiếc (giảm 56%)</p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <a
                href="#pricing"
                className="inline-flex h-11 items-center gap-2 rounded-full bg-[#362620] px-6 text-xs font-black uppercase tracking-wider text-white transition hover:bg-[#4E3830]"
              >
                Xem bảng giá <i className="ph-bold ph-arrow-down" />
              </a>
              <a
                href={ZALO_URL}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-11 items-center gap-2 rounded-full border border-[#362620]/30 px-6 text-xs font-bold uppercase tracking-wider text-[#362620] transition hover:border-[#362620] hover:bg-white"
              >
                <i className="ph-bold ph-chat-circle-dots text-base" />
                Nhắn Zalo nhận báo giá
              </a>
            </div>
          </div>

          <div className="lg:col-span-6">
            <img
              src="/quotes/sunflower/sunflower-1.png"
              alt="Sáp thơm treo phòng Sunflower"
              className="aspect-square w-full rounded-2xl object-cover shadow-[0_18px_50px_rgba(54,38,32,0.12)]"
            />
          </div>
        </div>

        {/* Dải thông số 6 cột ngang tinh gọn ngay dưới Hero */}
        <dl className="mt-12 grid grid-cols-2 gap-y-6 border-y border-[#E3D6C1] py-7 sm:grid-cols-3 lg:grid-cols-6 lg:divide-x lg:divide-[#E3D6C1]">
          {SPECS.map((spec, idx) => (
            <div key={spec.label} className={`${idx > 0 ? 'lg:pl-5' : ''} pr-3`}>
              <dt className="text-[11px] font-medium text-[#857063]">{spec.label}</dt>
              <dd className="mt-1 text-base font-black text-[#2B1E18]">{spec.value}</dd>
              {spec.note && <span className="text-[11px] font-semibold text-[#9A6728]">{spec.note}</span>}
            </div>
          ))}
        </dl>
      </section>

      {/* 2. Bảng giá đối tác & Ước tính chi phí */}
      <section id="pricing" className="scroll-mt-20 border-y border-[#E8DEC9] bg-white">
        <div className="mx-auto max-w-6xl px-5 py-14 sm:px-8 sm:py-20">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <Eyebrow>Báo giá lẻ &amp; sỉ</Eyebrow>
              <h2 className="mt-3 font-serif-display text-3xl font-normal text-[#2B1E18] sm:text-5xl">
                Bảng giá sản phẩm
              </h2>
            </div>
            <p className="text-xs text-[#7A6659]">Đơn giá theo số lượng đặt hàng · VNĐ / chiếc</p>
          </div>

          {/* Hàng 1: Bảng giá + Ảnh bằng chiều cao nhau tuyệt đối */}
          <div className="mt-9 grid gap-6 lg:grid-cols-12 lg:items-stretch">
            <div className="lg:col-span-7 flex flex-col">
              <div className="flex-1 overflow-hidden rounded-2xl border border-[#E5D9C3] flex flex-col">
                <table className="h-full w-full border-collapse text-left">
                  <thead>
                    <tr className="bg-[#362620] text-[10.5px] font-black uppercase tracking-[.12em] text-[#F5E8CE]">
                      <th className="px-5 py-3.5">Số lượng</th>
                      <th className="px-4 py-3.5 text-right">Đơn giá</th>
                      <th className="px-5 py-3.5 text-right">Tổng tiền (mốc đầu)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFE6D7] text-xs sm:text-sm">
                    {PRICE_TIERS.map((tier) => (
                      <tr
                        key={tier.label}
                        className={tier.best ? 'bg-[#F8EEDB] font-bold' : 'bg-white hover:bg-[#FAF7F2]'}
                      >
                        <td className={`px-5 py-4 font-bold text-[#2B1E18] ${tier.best ? 'border-l-4 border-l-[#C8964B]' : ''}`}>
                          {tier.label}
                        </td>
                        <td className="px-4 py-4 text-right font-black text-[#8F5A1B]">{formatVnd(tier.unitPrice)}</td>
                        <td className="px-5 py-4 text-right font-bold text-[#2B1E18]">{formatVnd(tier.sampleTotal)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="lg:col-span-5">
              <img
                src="/quotes/sunflower/sunflower-2.png"
                alt="Thẻ sáp thơm Sunflower số lượng lớn"
                className="h-full min-h-[240px] w-full rounded-2xl object-cover"
              />
            </div>
          </div>

          {/* Hàng 2: Ước tính nhanh trải ngang cân đối 100% */}
          <div className="mt-6 rounded-2xl border border-[#E5D9C3] bg-[#FAF7F2] p-5 sm:p-6">
            <div className="grid gap-5 lg:grid-cols-12 lg:items-center">
              <div className="lg:col-span-5 space-y-2.5">
                <div className="flex items-center gap-2.5">
                  <h3 className="text-sm font-black text-[#2B1E18]">Ước tính chi phí nhanh</h3>
                  <span className="rounded-full bg-[#F3E6CE] px-2.5 py-0.5 text-[10.5px] font-bold text-[#8F5A1B]">
                    {estimate.savingPct > 0 ? `Tiết kiệm ${estimate.savingPct}%` : 'Giá bán lẻ'}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_QTYS.map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => setCalcQty(q)}
                      className={`rounded-full px-3 py-1 text-xs font-bold transition cursor-pointer ${Number(calcQty) === q
                        ? 'bg-[#362620] text-[#F3D9A6]'
                        : 'bg-white text-[#5B473C] border border-[#E5D9C3] hover:bg-[#F3E6CE]'
                        }`}
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>

              <div className="lg:col-span-7 grid gap-3 sm:grid-cols-3">
                <label className="rounded-xl border border-[#E5D9C3] bg-white px-4 py-2.5">
                  <span className="block text-[10px] font-bold uppercase tracking-wider text-[#857063]">Số lượng (chiếc)</span>
                  <input
                    type="number"
                    min="1"
                    step="1"
                    value={calcQty}
                    onChange={(e) => setCalcQty(e.target.value)}
                    className="mt-0.5 w-full bg-transparent text-xl font-black text-[#2B1E18] outline-none"
                  />
                </label>
                <div className="rounded-xl border border-[#E5D9C3] bg-white px-4 py-2.5">
                  <span className="block text-[10px] font-bold uppercase tracking-wider text-[#857063]">Đơn giá áp dụng</span>
                  <p className="mt-0.5 text-xl font-black text-[#8F5A1B]">{formatVnd(estimate.tier.unitPrice)}</p>
                </div>
                <div className="rounded-xl bg-[#362620] px-4 py-2.5 text-white">
                  <span className="block text-[10px] font-bold uppercase tracking-wider text-[#E6C58B]">
                    {estimate.cartons > 0 ? `Tạm tính (~${estimate.cartons} thùng)` : 'Tạm tính'}
                  </span>
                  <p className="mt-0.5 text-xl font-black text-[#F7E0B5]">{formatVnd(estimate.total)}</p>
                </div>
              </div>
            </div>
          </div>

          <p className="mt-4 text-xs leading-6 text-[#7A6659]">
            Giá tham khảo theo số lượng. Phí vận chuyển, thuế và yêu cầu cá nhân hóa được xác nhận khi chốt đơn. Phù hợp làm quà tri ân, quà sự kiện và bộ quà thương hiệu.
          </p>
        </div>
      </section>

      {/* 3. Đóng gói & Quy trình đặt hàng theo yêu cầu */}
      <section className="mx-auto max-w-6xl px-5 py-14 sm:px-8 sm:py-20">
        <div className="grid items-start gap-10 lg:grid-cols-12 lg:gap-12">
          <div className="lg:col-span-5">
            <img
              src="/quotes/sunflower/sunflower-3.png"
              alt="Đóng gói thùng carton sáp thơm Sunflower"
              className="aspect-[4/5] w-full rounded-2xl object-cover"
            />
            <p className="mt-2.5 text-xs text-[#857063]">
              Thùng carton 40 × 30 × 20 cm có lớp giấy lót · Sức chứa dự kiến ~60 chiếc/thùng.
            </p>
          </div>

          <div className="lg:col-span-7 space-y-8">
            <div>
              <Eyebrow>Đóng gói &amp; Đặt hàng theo yêu cầu</Eyebrow>
              <h2 className="mt-3 font-serif-display text-3xl font-normal text-[#2B1E18] sm:text-4xl">
                Cá nhân hóa quà tặng doanh nghiệp
              </h2>
              <p className="mt-3 text-sm leading-7 text-[#5E4C42]">
                Trao đổi phương án thiết kế thẻ theo bộ nhận diện thương hiệu, thêm logo, lời chúc hoặc thông điệp sự kiện. Mùi hương và quy cách đóng gói riêng có thể tùy chỉnh theo từng đơn hàng.
              </p>
            </div>

            <ol className="divide-y divide-[#E3D6C1] border-y border-[#E3D6C1]">
              {PROCESS_STEPS.map((step) => (
                <li key={step.no} className="grid grid-cols-[44px_1fr] items-baseline gap-3 py-4">
                  <span className="font-serif-display text-2xl font-bold text-[#B37C35]">{step.no}</span>
                  <div>
                    <h3 className="text-sm font-black text-[#2B1E18]">{step.title}</h3>
                    <p className="mt-0.5 text-xs leading-6 text-[#6E5A4F]">{step.desc}</p>
                  </div>
                </li>
              ))}
            </ol>

            <p className="text-xs leading-6 text-[#7A6659]">
              <strong className="text-[#362620]">Lưu ý hợp tác:</strong> Điều khoản thanh toán, giao hàng và xử lý lỗi được thống nhất theo từng đơn. Sức chứa ~60 chiếc/thùng là ước tính, quy cách thực tế xác nhận khi chốt đơn.
            </p>
          </div>
        </div>
      </section>

      {/* 4. Hướng dẫn sử dụng & Bảo quản */}
      <section className="border-t border-[#E8DEC9] bg-white">
        <div className="mx-auto max-w-6xl px-5 py-14 sm:px-8 sm:py-20">
          <div className="grid items-center gap-10 lg:grid-cols-12 lg:gap-12">
            <img
              src="/quotes/sunflower/sunflower-4.jpg"
              alt="Thông số kích thước sáp thơm Sunflower 10x15cm"
              className="lg:col-span-5 aspect-square w-full rounded-2xl object-cover"
            />

            <div className="lg:col-span-7 space-y-7">
              <div>
                <Eyebrow>Hướng dẫn sử dụng</Eyebrow>
                <h2 className="mt-3 font-serif-display text-3xl font-normal text-[#2B1E18] sm:text-4xl">
                  Hương thơm cho góc nhỏ
                </h2>
              </div>

              <div className="grid gap-6 sm:grid-cols-2 border-b border-[#EFE6D7] pb-6">
                <div>
                  <p className="text-[10px] font-black uppercase tracking-[.18em] text-[#9A6728]">01 / Cách treo</p>
                  <p className="mt-1.5 text-sm leading-6 text-[#4A3A32]">
                    Luồn dây hoặc móc qua lỗ trên thẻ giấy. Treo ở vị trí khô ráo, thoáng nhẹ để hương thơm lan tỏa tự nhiên.
                  </p>
                </div>
                <div>
                  <p className="text-[10px] font-black uppercase tracking-[.18em] text-[#9A6728]">02 / Thưởng hương</p>
                  <p className="mt-1.5 text-sm leading-6 text-[#4A3A32]">
                    Không cần đốt hay dùng điện. Có thể thay đổi vị trí treo tùy theo không gian và sở thích.
                  </p>
                </div>
              </div>

              <div className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
                {USAGE_PLACES.map((place) => (
                  <div key={place.title}>
                    <h3 className="text-xs font-black text-[#2B1E18]">• {place.title}</h3>
                    <p className="mt-1 text-xs leading-5 text-[#6E5A4F]">{place.desc}</p>
                  </div>
                ))}
              </div>

              <p className="rounded-xl bg-[#F8EEDB]/75 px-4 py-3 text-xs leading-6 text-[#5B473C]">
                <strong className="text-[#362620]">Bảo quản:</strong> Không đốt, không ăn. Tránh ánh nắng trực tiếp, nơi nóng (như ô tô đỗ ngoài trời) và bề mặt dễ bám dầu. Để xa trẻ nhỏ và thú cưng.
              </p>
            </div>
          </div>

          {/* CTA cuối trang gọn đẹp */}
          <div className="mt-14 flex flex-col items-center justify-between gap-5 rounded-3xl bg-[#362620] px-7 py-8 text-white sm:flex-row sm:px-10">
            <div>
              <h3 className="font-serif-display text-2xl sm:text-3xl">Đặt sỉ hoặc cá nhân hóa Sunflower?</h3>
              <p className="mt-1 text-xs text-white/75 sm:text-sm">Gửi số lượng, mùi hương và thời điểm nhận hàng để Candlet xác nhận ngay.</p>
            </div>
            <div className="flex flex-wrap gap-3">
              <a
                href={ZALO_URL}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-11 items-center gap-2 rounded-full bg-[#F3D9A6] px-6 text-xs font-black uppercase tracking-wider text-[#2B1E18] transition hover:bg-white"
              >
                <i className="ph-bold ph-chat-circle-dots text-base" />
                Nhắn Zalo
              </a>
              <a
                href="tel:0328624761"
                className="inline-flex h-11 items-center gap-2 rounded-full border border-white/25 px-5 text-xs font-bold text-white transition hover:bg-white/10"
              >
                <i className="ph-bold ph-phone-call text-base" />
                032.862.4761
              </a>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
