import { getShippingCarrier, getTrackingNumber, inferLegacyCarrier } from './shippingCarriers';

const escapeHtml = (value) => String(value ?? '')
  .replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;')
  .replaceAll("'", '&#039;');

const formatPrice = (value) => `${Math.round(Number(value) || 0).toLocaleString('vi-VN')} VNĐ`;

const formatOrderDateParts = (value) => {
  if (!value) return { date: '—', time: '' };
  const d = new Date(value);
  const pad = (n) => String(n).padStart(2, '0');
  return {
    date: `${pad(d.getDate())}-${pad(d.getMonth() + 1)}-${d.getFullYear()}`,
    time: `${pad(d.getHours())}:${pad(d.getMinutes())}`,
  };
};

const formatDate = (value) => {
  if (!value) return '—';
  const { date, time } = formatOrderDateParts(value);
  return `${date} ${time}`.trim();
};

const SOURCE_LABEL_MAP = {
  shopee: 'SHOPEE',
  tiktok: 'TIKTOK',
  website: 'WEBSITE',
  pos: 'POS QUẦY',
  facebook: 'FACEBOOK',
  instagram: 'INSTAGRAM',
  'khác': 'KHÁC',
};

const normalizeRouteLabel = (value) => String(value || '')
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .replace(/Đ/g, 'D')
  .replace(/đ/g, 'd')
  .replace(/^(phuong|xa|thi tran|quan|huyen|thi xa|thanh pho|tinh)\s+/i, '')
  .trim()
  .toUpperCase();

const buildSmartTrackingUrl = (order) => {
  if (!order?.tracking_token || typeof window === 'undefined') return '';
  try {
    const hexPairs = String(order.tracking_token).slice(0, 16).match(/.{2}/g) || [];
    if (!hexPairs.length) return '';
    const code = btoa(String.fromCharCode(...hexPairs.map((v) => parseInt(v, 16))))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/g, '');
    return `${window.location.origin}/s/${code}?v=10`;
  } catch {
    return '';
  }
};

const getOrderPrintMeta = (order) => {
  const isWebsite = order.source === 'website';
  const orderCode = order.orderId || (order._id ? String(order._id).slice(-8).toUpperCase() : 'DH-CHUA-CO-MA');
  const isExpress = order.shippingMethod === 'express';
  const carrierId = inferLegacyCarrier(order);
  const carrier = carrierId ? getShippingCarrier(carrierId) : null;
  const carrierShortName = String(carrier?.shortName || order.shipping_carrier || order.pancake_details?.carrier || order.carrier || '').trim();
  const carrierFullName = String(carrier?.name || carrierShortName || 'CANDLET DELIVERY').trim();
  const explicitlySpx = carrierId === 'spx' || /^(spx|shopee[\s_-]*express)$/i.test(carrierShortName);
  const isCOD = order.payment_method === 'cash';
  const isTransfer = order.payment_method === 'transfer';
  const isManualTransfer = isTransfer && !isWebsite;
  const isRefunded = order.payment_status === 'refunded';
  const isTransferPaid = isTransfer && (order.payment_status === 'paid' || isManualTransfer);
  const isMarketplacePaid = ['shopee', 'tiktok'].includes(order.source);
  const paymentStatusLabel = isRefunded
    ? 'Đã hoàn tiền'
    : isTransferPaid
      ? 'Đã thanh toán CK'
      : isTransfer
        ? 'Chờ xác nhận CK'
        : isMarketplacePaid
          ? `Thanh toán qua ${SOURCE_LABEL_MAP[order.source] || order.source}`
          : order.status === 'completed'
            ? 'Đã thu tiền'
            : 'Thu hộ COD khi giao';
  const paidAmount = isTransferPaid ? Number(order.total_price || 0) : 0;
  const amountDue = isTransferPaid || isRefunded ? 0 : Number(order.total_price || 0);
  const subtotal = isWebsite
    ? ((order.total_price || 0) - (order.shipping_fee || 0) + (order.discount_amount || 0))
    : ((order.total_price || 0) + (order.discount_amount || 0));
  const waybill = getTrackingNumber(order) || orderCode;
  const sourceLabel = SOURCE_LABEL_MAP[order.source || 'khác'] || 'CANDLET';

  return {
    isWebsite,
    orderCode,
    isExpress,
    carrierShortName: carrierShortName || sourceLabel,
    carrierFullName: carrier?.name || carrierShortName || sourceLabel,
    carrierLogo: carrier?.logo || '',
    explicitlySpx,
    sourceLabel,
    isCOD,
    isTransfer,
    isRefunded,
    isTransferPaid,
    paymentStatusLabel,
    paidAmount,
    amountDue,
    subtotal,
    waybill,
  };
};

const renderCandletWaybillPage = (order, index, meta, options = {}) => {
  const details = order.pancake_details || {};
  const receiverName = details.recipient_name || order.customer_name || 'Khách hàng';
  const receiverPhone = details.recipient_phone || order.customer_phone || 'Chưa có SĐT';
  const receiverAddress = details.address || order.customer_address || 'Chưa cập nhật địa chỉ';
  const ward = normalizeRouteLabel(details.commune);
  const district = normalizeRouteLabel(details.district);
  const province = normalizeRouteLabel(details.province);
  const routeMain = [province, district, ward].filter(Boolean).join(' - ')
    || `${meta.sourceLabel} • ${meta.orderCode}`;
  const qrSubCode = district || province || meta.carrierShortName.toUpperCase();
  const smartUrl = buildSmartTrackingUrl(order);
  const trackingTarget = smartUrl || details.tracking_url || details.order_url || meta.waybill;
  const { date: orderDateStr, time: orderTimeStr } = formatOrderDateParts(order.ordered_at || order.createdAt);
  const weight = Number(order.shipping_weight || order.weight || 0);
  const deliveryInstruction = options.deliveryInstruction || 'Cho xem hàng, không thử';

  const itemRows = (order.items || []).map((item, idx) => `
    <li>
      <span class="item-main">
        <strong>${idx + 1}. ${escapeHtml(item.product_name || 'Sản phẩm')}</strong>${item.sku_label ? `<small>${escapeHtml(item.sku_label)}</small>` : ''}
      </span>
      <b class="item-qty">×${Number(item.quantity || 0)}</b>
    </li>
  `).join('');

  return {
    html: `
      <article class="print-page">
        <table class="waybill" cellspacing="0" cellpadding="0">
          <tbody>
            <!-- 1. Header: Logo Candlet Shop | Mã vạch -->
            <tr class="row-header">
              <td class="cell-brand" colspan="5">
                <img src="/logo.png" alt="Candlet Shop" class="wb-logo" />
              </td>
              <td class="cell-barcode" colspan="7">
                <svg id="barcode-${index}" class="wb-barcode"></svg>
                <p class="code-line"><span>Mã vận đơn:</span><strong>${escapeHtml(meta.waybill)}</strong></p>
                <p class="code-line"><span>Mã đơn hàng:</span><strong>${escapeHtml(meta.orderCode)}</strong></p>
              </td>
            </tr>

            <!-- 2. Người gửi / Người nhận -->
            <tr class="row-parties">
              <td class="cell-party" colspan="6">
                <span class="eyebrow">TỪ</span>
                <strong class="party-name">Candlet Shop</strong>
                <p class="party-addr">Số 5, Ngõ 23/49 Đ. Đức Diễn, P. Phú Diễn, TP. Hà Nội</p>
                <p class="party-phone">SĐT: <strong>032.862.4761</strong></p>
              </td>
              <td class="cell-party cell-party-to" colspan="6">
                <span class="eyebrow eyebrow-dark">ĐẾN</span>
                <strong class="party-name">${escapeHtml(receiverName)}</strong>
                <p class="party-phone">SĐT: <strong>${escapeHtml(receiverPhone)}</strong></p>
                <p class="party-addr">${escapeHtml(receiverAddress)}</p>
              </td>
            </tr>

            <!-- 3. Tuyến giao & Hình thức dịch vụ -->
            <tr class="row-route">
              <td class="cell-route" colspan="8">${escapeHtml(routeMain)}</td>
              <td class="cell-service ${meta.isExpress ? 'is-express' : ''}" colspan="4">
                ${meta.isExpress ? '⚡ HỎA TỐC' : 'TIÊU CHUẨN'}
              </td>
            </tr>

            <!-- 4. Nội dung hàng & Cột QR -->
            <tr class="row-body">
              <td class="cell-goods" colspan="8">
                ${itemRows ? `<ol class="goods-list">${itemRows}</ol>` : '<p class="goods-empty">Chưa có thông tin sản phẩm</p>'}
                ${order.note ? `<p class="order-note"><strong>Ghi chú:</strong> ${escapeHtml(order.note)}</p>` : ''}
                <p class="care-note">Quý khách vui lòng quay video mở hộp để Candlet hỗ trợ đổi mới 1-1 nhanh nhất.</p>
              </td>
              <td class="cell-qr" colspan="4">
                <figure class="qr-figure">
                  <span id="qr-${index}" class="wb-qr-box"></span>
                  <figcaption>
                    <strong>${escapeHtml(qrSubCode)}</strong>
                    ${smartUrl ? '<small>Quét theo dõi đơn</small>' : ''}
                  </figcaption>
                </figure>
                <p class="order-date">
                  <small>Ngày đặt hàng</small>
                  <strong>${escapeHtml(orderDateStr)}</strong>
                  ${orderTimeStr ? `<span>${escapeHtml(orderTimeStr)}</span>` : ''}
                </p>
              </td>
            </tr>

            <!-- 5. Tiền thu hộ COD & Chữ ký người nhận -->
            <tr class="row-payment">
              <td class="cell-cod" colspan="6">
                <span class="eyebrow">TIỀN THU NGƯỜI NHẬN</span>
                <strong class="cod-amount">${escapeHtml(formatPrice(meta.amountDue))}</strong>
                <small class="cod-sub">${meta.amountDue > 0 ? 'Thu hộ khi giao hàng' : 'Không thu tiền người nhận'}</small>
              </td>
              <td class="cell-sign" colspan="6">
                ${weight > 0 ? `<p class="weight-line">Khối lượng: <strong>${weight.toLocaleString('vi-VN')} g</strong></p>` : ''}
                <fieldset class="sign-box">
                  <legend>Chữ ký người nhận</legend>
                  <small>Xác nhận hàng nguyên vẹn, không bể/vỡ</small>
                </fieldset>
              </td>
            </tr>

            <!-- 6. Chỉ dẫn giao hàng -->
            <tr class="row-instruction">
              <td colspan="7" class="cell-inst-left">
                Chỉ dẫn: <strong>${escapeHtml(deliveryInstruction)}</strong>
              </td>
              <td colspan="5" class="cell-inst-right">
                Hàng dễ vỡ · Nhẹ tay
              </td>
            </tr>

            <!-- 7. Footer Candlet Shop -->
            <tr class="row-footer">
              <td colspan="5" class="cell-footer-left"><strong>CANDLET SHOP</strong></td>
              <td colspan="7" class="cell-footer-right">Hotline: 032.862.4761 · candlet.shop</td>
            </tr>
          </tbody>
        </table>
      </article>
    `,
    barcode: { id: `barcode-${index}`, value: meta.waybill, displayValue: false },
    qr: { id: `qr-${index}`, value: String(trackingTarget) },
  };
};

const renderReceiptPage = (order, index, meta) => {
  const createdAt = formatDate(order.ordered_at || order.createdAt);
  const rows = (order.items || []).map((item) => `
    <tr>
      <td class="r-item-cell">
        <div class="r-item-name">${escapeHtml(item.product_name || 'Sản phẩm')}</div>
        ${item.sku_label ? `<div class="r-item-sub">${escapeHtml(item.sku_label)}</div>` : ''}
        <div class="r-item-sub">${Number(item.quantity || 0)} x ${formatPrice(item.unit_price)}</div>
      </td>
      <td class="r-item-total">${formatPrice((Number(item.unit_price) || 0) * (Number(item.quantity) || 0))}</td>
    </tr>
  `).join('');

  return {
    html: `
      <section class="print-page">
        <div class="receipt">
          <div class="r-header">
            <img src="/logo.png" alt="Candlet Shop" class="r-logo" />
            <h1>CANDLET SHOP</h1>
            <p>candlet.shop • Hotline: 032.862.4761</p>
          </div>
          <div class="r-divider"></div>
          <div class="r-info">
            <div class="r-row"><span>Mã đơn:</span><strong>#${escapeHtml(meta.orderCode)}</strong></div>
            <div class="r-row"><span>Ngày:</span><strong>${escapeHtml(createdAt)}</strong></div>
            <div class="r-row"><span>Khách:</span><strong>${escapeHtml(order.customer_name || 'Khách lẻ')}</strong></div>
            ${order.customer_phone ? `<div class="r-row"><span>SĐT:</span><strong>${escapeHtml(order.customer_phone)}</strong></div>` : ''}
            ${order.customer_address ? `<div class="r-row"><span>Đ/C:</span><strong>${escapeHtml(order.customer_address)}</strong></div>` : ''}
            <div class="r-row"><span>Hình thức:</span><strong>${meta.isTransfer ? 'Chuyển khoản' : 'Tiền mặt / COD'}</strong></div>
            <div class="r-row"><span>Thanh toán:</span><strong>${escapeHtml(meta.paymentStatusLabel)}</strong></div>
          </div>
          <div class="r-divider"></div>
          <table class="r-table">
            <thead>
              <tr><th>Sản phẩm</th><th class="r-right">T.Tiền</th></tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>
          <div class="r-divider"></div>
          <div>
            <div class="r-row"><span>Tiền hàng:</span><strong>${formatPrice(meta.subtotal)}</strong></div>
            ${(order.discount_amount || 0) > 0 ? `<div class="r-row"><span>Giảm giá:</span><strong>- ${formatPrice(order.discount_amount)}</strong></div>` : ''}
            ${meta.isTransferPaid ? `<div class="r-row"><span>Đã thanh toán:</span><strong>- ${formatPrice(meta.paidAmount)}</strong></div>` : ''}
            <div class="r-grand">
              <span>${meta.isTransferPaid || meta.isRefunded ? 'CÒN PHẢI THU' : 'TỔNG CỘNG'}</span>
              <span>${formatPrice(meta.amountDue)}</span>
            </div>
          </div>
          ${order.note ? `<p class="r-note">Ghi chú: ${escapeHtml(order.note)}</p>` : ''}
          <div class="r-footer">
            <p>Cảm ơn quý khách đã chọn Candlet Shop!</p>
            <svg id="barcode-${index}" class="r-barcode"></svg>
          </div>
        </div>
      </section>
    `,
    barcode: { id: `barcode-${index}`, value: meta.orderCode, displayValue: true },
    qr: null,
  };
};

export const printInvoicesBatch = (orders, options = {}) => {
  if (!Array.isArray(orders) || orders.length === 0) return false;

  const normalizedOptions = typeof options === 'string'
    ? { templateMode: options, paperSize: 'A6' }
    : options;
  const templateMode = normalizedOptions.templateMode || 'waybill_a6';
  const paperSize = normalizedOptions.paperSize || 'A6';
  const deliveryInstruction = normalizedOptions.deliveryInstruction || 'Cho xem hàng, không thử';

  const PAPER_PRESETS = {
    A6: { pageSizeCss: 'size: A6 portrait;', previewWidthMm: 105, targetHeightMm: 144, label: 'A6 (105×148mm)' },
    '100x150': { pageSizeCss: 'size: 100mm 150mm;', previewWidthMm: 100, targetHeightMm: 146, label: 'Nhiệt 100×150mm' },
    A7: { pageSizeCss: 'size: A7 portrait;', previewWidthMm: 74, targetHeightMm: 101, label: 'A7 (74×105mm)' },
    auto: { pageSizeCss: '', previewWidthMm: 105, targetHeightMm: 144, label: 'Theo khổ máy in' },
  };
  const activePaper = PAPER_PRESETS[paperSize] || PAPER_PRESETS.A6;

  const printWindow = window.open('', '_blank');
  if (!printWindow) {
    alert('Trình duyệt đã chặn cửa sổ bật lên (Pop-up). Vui lòng cho phép Pop-up để in đơn hàng loạt.');
    return false;
  }

  const renderedPages = orders.map((order, index) => {
    const meta = getOrderPrintMeta(order);
    const useWaybill = templateMode === 'waybill_a6'
      || templateMode === 'shipping_label'
      || (templateMode === 'auto' && order.source !== 'pos');
    return useWaybill
      ? renderCandletWaybillPage(order, index, meta, { deliveryInstruction })
      : renderReceiptPage(order, index, meta);
  });

  const barcodes = renderedPages.map((p) => p.barcode).filter(Boolean);
  const qrs = renderedPages.map((p) => p.qr).filter(Boolean);

  const html = `
    <!DOCTYPE html>
    <html lang="vi">
    <head>
      <meta charset="UTF-8">
      <title>In vận đơn Candlet (${orders.length} đơn • ${activePaper.label})</title>
      <link rel="preconnect" href="https://fonts.googleapis.com">
      <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
      <link href="https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:ital,wght@0,400;0,500;0,600;0,700;0,800;1,400;1,600&display=swap" rel="stylesheet">
      <style>
        @page { ${activePaper.pageSizeCss} margin: 1.5mm; }
        * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
        html, body {
          margin: 0; padding: 0; background: #e7e5e4; color: #111;
          font-family: 'Be Vietnam Pro', 'Segoe UI', Roboto, Arial, sans-serif;
          font-variant-numeric: tabular-nums;
          -webkit-font-smoothing: antialiased;
        }
        .toolbar {
          position: sticky; top: 0; z-index: 50;
          display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px;
          padding: 10px 18px; background: #1c1917; color: #fff;
        }
        .toolbar strong { font-size: 13px; font-weight: 700; }
        .toolbar .actions { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
        .toolbar label { font-size: 11.5px; display: inline-flex; align-items: center; gap: 5px; color: #e7e5e4; }
        .toolbar select {
          padding: 5px 8px; border-radius: 6px; border: 1px solid #57534e;
          background: #292524; color: #fff; font-size: 11.5px; font-weight: 600; font-family: inherit;
        }
        .toolbar button {
          padding: 7px 14px; border-radius: 8px; border: 1px solid #57534e;
          background: #292524; color: #fff; font-weight: 700; font-size: 12px; cursor: pointer; font-family: inherit;
        }
        .toolbar button.primary { background: #16a34a; border-color: #16a34a; }
        .pages-wrap { display: flex; flex-direction: column; align-items: center; gap: 14px; padding: 16px 8px; }
        .print-page {
          width: ${activePaper.previewWidthMm - 3}mm;
          height: ${activePaper.targetHeightMm}mm;
          max-width: 100%;
          background: #fff;
          box-shadow: 0 4px 18px rgba(0,0,0,0.14);
          overflow: hidden;
          display: flex;
          flex-direction: column;
          break-after: page; page-break-after: always;
          break-inside: avoid; page-break-inside: avoid;
        }
        .print-page:last-child { break-after: auto; page-break-after: auto; }

        /* ═══ CANDLET WAYBILL TABLE — CHỮ TO RÕ, GỌN KHOẢNG TRẮNG ═══ */
        .waybill {
          width: 100%;
          height: 100%;
          border-collapse: collapse;
          table-layout: fixed;
          border: 1.6px solid #111;
          font-size: 10.5px;
          line-height: 1.24;
        }
        .waybill td { vertical-align: top; padding: 0.42em 0.58em; overflow-wrap: anywhere; }
        .waybill p, .waybill figure, .waybill ol { margin: 0; }

        /* Badges & Labels */
        .badge-dark {
          display: inline-block; padding: 0.12em 0.48em; background: #111; color: #fff;
          font-size: 0.82em; font-weight: 800; letter-spacing: 0.25px; border-radius: 2.5px;
        }
        .badge-outline {
          display: inline-block; padding: 0.08em 0.44em; border: 1px solid #111;
          font-size: 0.8em; font-weight: 700; border-radius: 2.5px;
        }
        .eyebrow {
          display: inline-block; margin-bottom: 0.2em;
          font-size: 0.74em; font-weight: 800; letter-spacing: 0.35px; color: #555;
        }
        .eyebrow-dark { color: #111; }

        /* 1. Header */
        .row-header td { border-bottom: 1.3px solid #111; vertical-align: middle; }
        .cell-brand { border-right: 0.9px dashed #444; text-align: center; padding: 0.5em 0.6em !important; }
        .wb-logo { display: block; max-width: 92%; max-height: 4.8em; object-fit: contain; margin: 0 auto; }

        .cell-barcode { padding: 0.35em 0.55em !important; }
        .wb-barcode { display: block; width: 100%; height: 4em; margin-bottom: 0.25em; }
        .code-line { display: flex; justify-content: space-between; gap: 0.35em; font-size: 0.88em; line-height: 1.25; }
        .code-line span { color: #333; white-space: nowrap; }
        .code-line strong { font-weight: 800; text-align: right; }

        /* 2. Parties */
        .row-parties td { border-bottom: 1.1px solid #111; }
        .cell-party-to { border-left: 0.9px dashed #444; }
        .party-name { display: block; font-size: 1.12em; font-weight: 800; color: #000; margin-bottom: 0.12em; }
        .party-phone { font-size: 0.96em; margin-bottom: 0.12em; color: #111; }
        .party-addr { font-size: 0.94em; line-height: 1.26; color: #111; }

        /* 3. Route */
        .row-route td { border-bottom: 1.3px solid #111; vertical-align: middle; padding: 0.38em 0.55em; }
        .cell-route {
          background: #f4f4f5; text-align: center;
          font-size: 1.38em; font-weight: 800; letter-spacing: 0.15px; line-height: 1.12;
        }
        .cell-service {
          border-left: 1.2px solid #111; text-align: center;
          font-size: 0.98em; font-weight: 800; white-space: nowrap;
        }
        .cell-service.is-express { background: #111; color: #fff; }

        /* 4. Body (Goods + QR) */
        .row-body { height: 100%; }
        .row-body td { border-bottom: 1px dashed #444; }
        .cell-goods { position: relative; }
        .goods-list { padding-left: 0; list-style: none; }
        .goods-list li {
          display: flex; justify-content: space-between; align-items: flex-start; gap: 0.55em;
          padding: 0.32em 0; border-bottom: 0.8px dotted #bbb;
        }
        .goods-list li:first-child { padding-top: 0; }
        .goods-list li:last-child { border-bottom: none; }
        .item-main { flex: 1; min-width: 0; }
        .item-main strong { display: block; font-size: 1.18em; font-weight: 800; color: #000; line-height: 1.24; }
        .item-main small { display: block; font-size: 1em; font-weight: 600; color: #222; margin-top: 0.14em; line-height: 1.25; }
        .item-qty {
          padding: 0.14em 0.55em; border: 1.3px solid #111; border-radius: 3px;
          font-size: 1.15em; font-weight: 800; white-space: nowrap;
        }
        .goods-empty { font-size: 0.92em; color: #555; font-style: italic; }
        .order-note {
          margin-top: 0.42em !important; padding: 0.28em 0.45em; background: #f4f4f5;
          border-left: 2.5px solid #111; font-size: 0.9em; line-height: 1.25;
        }
        .care-note { margin-top: 0.55em !important; font-size: 0.82em; color: #333; line-height: 1.25; }

        .cell-qr { border-left: 0.9px dashed #444; text-align: center; vertical-align: middle !important; padding: 0.4em !important; }
        .qr-figure { display: flex; flex-direction: column; align-items: center; }
        .wb-qr-box {
          display: block; width: 88%; max-width: 8.6em; aspect-ratio: 1 / 1;
          padding: 0.22em; border: 1px solid #111; border-radius: 3px; background: #fff; margin-bottom: 0.25em;
        }
        .wb-qr-box img, .wb-qr-box canvas { width: 100% !important; height: auto !important; display: block; }
        .qr-figure figcaption strong { display: block; font-size: 0.96em; font-weight: 800; }
        .qr-figure figcaption small { display: block; font-size: 0.74em; color: #333; }
        .order-date {
          margin-top: 0.48em !important; padding-top: 0.35em; border-top: 0.9px dashed #666;
          display: flex; flex-direction: column; align-items: center;
        }
        .order-date small { font-size: 0.76em; color: #444; }
        .order-date strong { font-size: 1em; font-weight: 800; }
        .order-date span { font-size: 0.94em; font-weight: 700; color: #111; }

        /* 5. Payment & Signature */
        .row-payment td { border-bottom: 1px dashed #444; vertical-align: middle; }
        .cell-cod { text-align: center; }
        .cod-amount { display: block; font-size: 2.05em; font-weight: 800; letter-spacing: -0.4px; color: #000; line-height: 1.1; }
        .cod-sub { display: block; margin-top: 0.18em; font-size: 0.82em; font-weight: 600; color: #333; }

        .cell-sign { border-left: 0.9px dashed #444; }
        .weight-line { font-size: 0.84em; text-align: right; color: #222; margin-bottom: 0.22em !important; }
        .sign-box {
          margin: 0; padding: 0.35em 0.45em 0.75em; border: 0.9px dashed #555; border-radius: 3px; text-align: center;
        }
        .sign-box legend { padding: 0 0.35em; font-size: 0.84em; font-weight: 800; color: #111; }
        .sign-box small { display: block; font-size: 0.76em; color: #444; line-height: 1.2; }

        /* 6. Instruction (không dùng flex trên td để giữ đúng colspan) */
        .row-instruction td { padding: 0.38em 0.58em; vertical-align: middle; font-size: 0.88em; }
        .cell-inst-left strong { font-size: 1.04em; font-weight: 800; }
        .cell-inst-right { text-align: right; font-size: 0.82em; color: #333; white-space: nowrap; }

        /* 7. Footer (không dùng flex trên td để giữ đúng colspan) */
        .row-footer td { background: #111; color: #fff; padding: 0.42em 0.58em; vertical-align: middle; font-size: 0.84em; }
        .cell-footer-left strong { font-size: 1.05em; font-weight: 800; letter-spacing: 0.6px; white-space: nowrap; }
        .cell-footer-right { text-align: right; color: #f5f5f4; white-space: nowrap; }

        /* ═══ RECEIPT (RESPONSIVE) ═══ */
        .receipt { padding: 4mm 3.5mm; font-size: 9.2px; line-height: 1.38; }
        .r-header { text-align: center; margin-bottom: 5px; }
        .r-logo { max-width: 28mm; max-height: 9mm; object-fit: contain; margin-bottom: 3px; }
        .r-header h1 { margin: 0; font-size: 14px; font-weight: 800; letter-spacing: 0.5px; }
        .r-header p { margin: 2px 0 0; font-size: 8px; }
        .r-divider { border-top: 1px dashed #111; margin: 4px 0; }
        .r-row { display: flex; justify-content: space-between; gap: 8px; margin-bottom: 2px; font-size: 8.8px; }
        .r-row strong { text-align: right; font-weight: 700; }
        .r-table { width: 100%; border-collapse: collapse; margin: 3px 0; }
        .r-table th { padding: 2.5px 0; text-align: left; border-bottom: 1.3px solid #111; font-size: 8.2px; text-transform: uppercase; font-weight: 800; }
        .r-table .r-right { text-align: right; }
        .r-item-cell { padding: 2.5px 0; vertical-align: top; }
        .r-item-name { font-weight: 700; font-size: 9px; }
        .r-item-sub { font-size: 7.6px; color: #444; }
        .r-item-total { padding: 2.5px 0; text-align: right; vertical-align: top; font-weight: 700; white-space: nowrap; }
        .r-grand { display: flex; justify-content: space-between; margin-top: 4px; padding-top: 4px; border-top: 1.4px solid #111; font-size: 11.5px; font-weight: 800; }
        .r-note { margin: 4px 0 0; font-size: 8px; font-style: italic; }
        .r-footer { margin-top: 6px; text-align: center; font-size: 8.2px; font-weight: 600; }
        .r-barcode { max-width: 100%; margin-top: 4px; }

        @media print {
          html, body { background: #fff; width: 100%; height: 100%; }
          .toolbar { display: none !important; }
          .pages-wrap { padding: 0; gap: 0; width: 100%; display: block; }
          .print-page {
            width: 100% !important;
            height: 98.5vh !important;
            max-width: 100% !important;
            max-height: 98.5vh !important;
            box-shadow: none;
            margin: 0 auto;
            zoom: 1 !important;
          }
          .waybill {
            font-size: clamp(7.2px, 2.85vw, 13.5px);
          }
        }
      </style>
    </head>
    <body>
      <div class="toolbar">
        <strong>IN VẬN ĐƠN CANDLET • ${orders.length} ĐƠN • ${escapeHtml(activePaper.label)}</strong>
        <div class="actions">
          <label>
            Tỷ lệ vừa giấy:
            <select id="scale-select" onchange="applyManualScale(this.value)">
              <option value="auto" selected>Tự co vừa 1 trang</option>
              <option value="1">100%</option>
              <option value="0.95">95%</option>
              <option value="0.9">90%</option>
              <option value="0.85">85%</option>
              <option value="0.8">80%</option>
            </select>
          </label>
          <button class="primary" onclick="window.print()">In tất cả (${orders.length} phiếu)</button>
          <button onclick="window.close()">Đóng</button>
        </div>
      </div>

      <div class="pages-wrap">
        ${renderedPages.map((p) => p.html).join('')}
      </div>

      <script src="https://cdn.jsdelivr.net/npm/jsbarcode@3.11.5/dist/JsBarcode.all.min.js"></script>
      <script src="https://cdn.jsdelivr.net/npm/qrcodejs@1.0.0/qrcode.min.js"></script>
      <script>
        var TARGET_HEIGHT_MM = ${activePaper.targetHeightMm};
        function mmToPx(mm) { return mm * 3.7795275591; }

        function fitPagesAuto() {
          var maxPx = mmToPx(TARGET_HEIGHT_MM);
          document.querySelectorAll('.print-page').forEach(function(page) {
            page.style.zoom = '1';
            var h = page.scrollHeight;
            if (h > maxPx && maxPx > 0) {
              var ratio = Math.max(0.65, Math.floor((maxPx / h) * 100) / 100);
              page.style.zoom = String(ratio);
            }
          });
        }

        function applyManualScale(val) {
          if (val === 'auto') {
            fitPagesAuto();
            return;
          }
          document.querySelectorAll('.print-page').forEach(function(page) {
            page.style.zoom = String(val);
          });
        }

        window.onload = function() {
          var barcodes = ${JSON.stringify(barcodes)};
          var qrs = ${JSON.stringify(qrs)};
          barcodes.forEach(function(item) {
            try {
              JsBarcode('#' + item.id, item.value, {
                format: 'CODE128',
                width: 1.5,
                height: item.displayValue ? 28 : 38,
                displayValue: !!item.displayValue,
                fontSize: 10,
                margin: 0
              });
            } catch (e) {}
          });
          qrs.forEach(function(item) {
            try {
              var el = document.getElementById(item.id);
              if (el) {
                new QRCode(el, {
                  text: item.value,
                  width: 160,
                  height: 160,
                  correctLevel: QRCode.CorrectLevel.M
                });
              }
            } catch (e) {}
          });
          var ready = (document.fonts && document.fonts.ready) ? document.fonts.ready : Promise.resolve();
          ready.then(function() {
            setTimeout(function() {
              fitPagesAuto();
              window.print();
            }, 350);
          });
        };
      </script>
    </body>
    </html>
  `;

  printWindow.document.write(html);
  printWindow.document.close();
  return true;
};

export const printPickingList = (orders) => {
  if (!Array.isArray(orders) || orders.length === 0) return false;

  const printWindow = window.open('', '_blank');
  if (!printWindow) {
    alert('Trình duyệt đã chặn cửa sổ bật lên (Pop-up). Vui lòng cho phép Pop-up để in phiếu nhặt hàng.');
    return false;
  }

  const summaryMap = new Map();
  let totalUnits = 0;

  orders.forEach((order) => {
    const code = order.orderId || String(order._id || '').slice(-6).toUpperCase();
    (order.items || []).forEach((item) => {
      const name = item.product_name || 'Sản phẩm';
      const sku = item.sku_label || '';
      const key = `${name}|||${sku}`;
      const qty = Number(item.quantity || 0);
      totalUnits += qty;
      const existing = summaryMap.get(key) || { name, sku, quantity: 0, orderCodes: [] };
      existing.quantity += qty;
      existing.orderCodes.push(`${code} (x${qty})`);
      summaryMap.set(key, existing);
    });
  });

  const rows = [...summaryMap.values()].sort((a, b) => b.quantity - a.quantity || a.name.localeCompare(b.name, 'vi'));
  const nowStr = formatDate(new Date());

  const html = `
    <!DOCTYPE html>
    <html lang="vi">
    <head>
      <meta charset="UTF-8">
      <title>Phiếu nhặt hàng (${orders.length} đơn) - Candlet Shop</title>
      <link rel="preconnect" href="https://fonts.googleapis.com">
      <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
      <link href="https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:wght@400;600;700;800&display=swap" rel="stylesheet">
      <style>
        @page { size: A4 portrait; margin: 12mm; }
        * { box-sizing: border-box; }
        body { font-family: 'Be Vietnam Pro', 'Segoe UI', Roboto, Arial, sans-serif; color: #111; margin: 0; padding: 16px; font-size: 13px; }
        .toolbar { display: flex; justify-content: space-between; align-items: center; padding: 10px 14px; background: #1c1917; color: #fff; border-radius: 8px; margin-bottom: 16px; }
        .toolbar button { padding: 6px 14px; border-radius: 6px; border: none; font-weight: 700; cursor: pointer; margin-left: 6px; }
        .toolbar .primary { background: #16a34a; color: #fff; }
        h1 { margin: 0 0 4px; font-size: 20px; }
        .meta { color: #555; font-size: 12px; margin-bottom: 14px; }
        table { width: 100%; border-collapse: collapse; }
        th, td { border: 1px solid #d6d3d1; padding: 8px 10px; text-align: left; vertical-align: top; }
        th { background: #f5f5f4; font-size: 12px; text-transform: uppercase; }
        .center { text-align: center; }
        .qty { font-size: 15px; font-weight: 900; text-align: center; }
        .codes { font-size: 11px; color: #57534e; line-height: 1.4; }
        .check-box { display: inline-block; width: 16px; height: 16px; border: 1.5px solid #111; border-radius: 3px; }
        @media print {
          body { padding: 0; }
          .toolbar { display: none !important; }
        }
      </style>
    </head>
    <body>
      <div class="toolbar">
        <strong>PHIẾU NHẶT HÀNG TỔNG HỢP</strong>
        <div>
          <button class="primary" onclick="window.print()">In phiếu nhặt hàng</button>
          <button onclick="window.close()">Đóng</button>
        </div>
      </div>
      <h1>PHIẾU NHẶT HÀNG — CANDLET SHOP</h1>
      <p class="meta">Thời gian in: <strong>${escapeHtml(nowStr)}</strong> • Tổng số đơn: <strong>${orders.length}</strong> • Tổng số lượng sản phẩm: <strong>${totalUnits}</strong></p>
      <table>
        <thead>
          <tr>
            <th class="center" style="width: 44px;">STT</th>
            <th>Sản phẩm & Phân loại</th>
            <th class="center" style="width: 80px;">Tổng SL</th>
            <th>Thuộc đơn hàng</th>
            <th class="center" style="width: 56px;">Đã nhặt</th>
          </tr>
        </thead>
        <tbody>
          ${rows.map((row, idx) => `
            <tr>
              <td class="center">${idx + 1}</td>
              <td>
                <strong>${escapeHtml(row.name)}</strong>
                ${row.sku ? `<div style="font-size:11.5px;color:#57534e;margin-top:2px;">Phân loại: ${escapeHtml(row.sku)}</div>` : ''}
              </td>
              <td class="qty">${row.quantity}</td>
              <td class="codes">${escapeHtml(row.orderCodes.join(', '))}</td>
              <td class="center"><span class="check-box"></span></td>
            </tr>
          `).join('')}
        </tbody>
      </table>
      <script>window.onload = function() { setTimeout(function() { window.print(); }, 250); };</script>
    </body>
    </html>
  `;

  printWindow.document.write(html);
  printWindow.document.close();
  return true;
};
