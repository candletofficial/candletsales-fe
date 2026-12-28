import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import Layout from '../components/Layout';
import OrderItemMaterialsModal from '../components/OrderItemMaterialsModal';
import OrderCustomerDetails from '../components/OrderCustomerDetails';
import { orderService } from '../services/orderService';
import { productService } from '../services/productService';
import { couponService } from '../services/couponService';
import systemConfigService from '../services/systemConfigService';
import { fundService } from '../services/fundService';
import { printInvoice } from '../utils/printInvoice';
import { getImageUrl } from '../utils/imageUtils';
import { shippingDiscountLabel, shippingDiscountConditions } from '../utils/couponUtils';
import { SHIPPING_CARRIERS, getShippingCarrier, getTrackingNumber, inferLegacyCarrier } from '../utils/shippingCarriers';

// ── Helpers ────────────────────────────────────────────────────────
const formatPrice = (n) =>
  Math.round(n ?? 0).toLocaleString('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 });

const formatDate = (d) =>
  d ? new Date(d).toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';

const marketplaceSettlement = (order) => {
  const reconciliation = order?.marketplace_reconciliation;
  const amount = Number(reconciliation?.amount || 0);
  if (order?.source !== 'shopee' || !reconciliation || !Number.isFinite(amount)) return null;
  return {
    amount,
    // Các đơn cũ dùng `expected`; trên giao diện chúng đều là đơn chờ thanh toán.
    state: reconciliation.settlement_state === 'expected'
      ? 'pending'
      : reconciliation.settlement_state,
  };
};

const isAwaitingApprovalOrPayment = (order) => {
  const isClosed = ['returned', 'cancelled'].includes(order?.status)
    || ['returning', 'returned', 'failed', 'cancelled'].includes(order?.delivery_status);
  if (isClosed) return false;

  const settlement = marketplaceSettlement(order);
  if (settlement) return settlement.state === 'pending';
  return order?.status === 'pending';
};

const currentItemUnitCost = (item, productMap) => {
  if (Array.isArray(item?.material_overrides)) return Number(item.unit_cost) || 0;
  const product = productMap.get(String(item?.product_id || ''))
    || productMap.get(String(item?.productId || ''));
  if (!product) return Number(item?.unit_cost) || 0;
  if (!item?.sku_id) return Number(product.base_cost) || 0;
  const sku = (product.skus || []).find(row => String(row.id) === String(item.sku_id));
  return sku ? (Number(sku.cost) || 0) : (Number(item.unit_cost) || 0);
};

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const SOURCE_LABELS = { shopee: 'Shopee', tiktok: 'TikTok', website: 'Website', pos: 'POS Quầy', facebook: 'Facebook', instagram: 'Instagram', 'khác': 'Khác' };

// Mô tả tiền đơn hàng sẽ vào quỹ nào (khớp resolveOrderRevenueAccount ở backend).
const getPaymentDestination = (source, method) => {
  if (method === 'transfer') {
    if (source === 'website') return { fund: 'Quỹ Website', detail: 'Khách chuyển khoản, doanh thu vào quỹ Website sau khi được xác nhận đã thanh toán.' };
    return { fund: 'Tài sản chung', detail: `Khách chuyển khoản trực tiếp cho shop, doanh thu tính vào Tài sản chung (đơn ${SOURCE_LABELS[source] || source}).` };
  }
  if (source === 'pos') return { fund: 'Quỹ POS', detail: 'Thu tiền mặt tại quầy, doanh thu vào quỹ POS.' };
  return { fund: 'Quỹ COD của đơn vị vận chuyển', detail: `Shipper thu hộ rồi đối soát. Tiền về quỹ COD của hãng vận chuyển đã bật; nếu hãng chưa bật quỹ COD thì vào Tài sản chung (đơn ${SOURCE_LABELS[source] || source}).` };
};

// Bộ lọc trạng thái thông minh: chỉ áp dụng cho đơn website hoặc đơn có link theo dõi.
const SMART_STATUS_STALE_MS = 24 * 60 * 60 * 1000;
const SMART_STATUS_ACTIVE = ['pending', 'confirmed', 'shipping', 'returning'];
const SMART_STATUS_OPTIONS = [
  { val: 'all' },
  { val: 'needs_update', label: 'Cần cập nhật (quá 1 ngày)' },
  { val: 'pending', label: 'Chờ xác nhận' },
  { val: 'confirmed', label: 'Đã chấp nhận' },
  { val: 'shipping', label: 'Đang giao hàng' },
  { val: 'delivered', label: 'Giao thành công' },
];
const isSmartStatusOrder = (order) => order?.source === 'website' || Boolean(order?.tracking_enabled);
const isSmartStatusStale = (order, now = Date.now()) => {
  if (!isSmartStatusOrder(order)) return false;
  if (['cancelled', 'returned'].includes(order.status)) return false;
  if (!SMART_STATUS_ACTIVE.includes(order.delivery_status || 'pending')) return false;
  const changedAt = new Date(order.delivery_status_updated_at || order.updatedAt || order.ordered_at).getTime();
  return Number.isFinite(changedAt) && now - changedAt > SMART_STATUS_STALE_MS;
};
const matchesSmartStatus = (order, filter) => {
  if (filter === 'all') return true;
  if (!isSmartStatusOrder(order)) return false;
  if (filter === 'needs_update') return isSmartStatusStale(order);
  if (['cancelled', 'returned'].includes(order.status)) return false;
  return (order.delivery_status || 'pending') === filter;
};

// ── Modal Tạo / Chỉnh sửa đơn hàng ───────────────────────────────
function OrderModal({ order, products, onClose, onSave, onDelete, onMarkReturn, onMarkSeeding, onMaterialsSaved, onTrackingCreated, onStatusSaved, isReplacementMode = false, isSeedingMode = false }) {
  const isEdit = !!order;
  const isCancelledOrder = isEdit && (order?.status === 'cancelled' || order?.delivery_status === 'cancelled');
  const [items, setItems] = useState(order?.items?.map(i => ({ ...i })) || []);
  const [materialsIndex, setMaterialsIndex] = useState(null);
  // totalPrice = tiền hàng thuần (chưa bao gồm shipping_fee của khách, chưa trừ discount)
  const [totalPrice, setTotalPrice] = useState(order ? (() => {
    if (order.source === 'shopee') return order.total_price + (order.discount_amount || 0);
    if (order.source === 'website') {
      // Website: total_price = tiền hàng + shipping_fee - discount
      return order.total_price - (order.shipping_fee || 0) + (order.discount_amount || 0);
    }
    // Legacy admin orders included shop-paid shipping in total_price. After the
    // next save, this flag prevents subtracting the shipping cost a second time.
    const legacyShipping = order.total_excludes_logistics === true ? 0 : (order.logistics_cost || 0);
    return order.total_price - legacyShipping + (order.discount_amount || 0);
  })() : 0);
  const [logisticsCost, setLogisticsCost] = useState(order?.logistics_cost ?? 0);
  // shipping_fee: chỉ dùng cho đơn website — phí vận chuyển khách trả (hỏa tốc / thường)
  const [shippingFee, setShippingFee] = useState(order?.shipping_fee || 0);
  const [note, setNote] = useState(order?.note || '');
  const [orderedAt, setOrderedAt] = useState(() => {
    if (order && order.ordered_at) {
      const d = new Date(order.ordered_at);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    }
    return today();
  });
  const [source, setSource] = useState(order?.source || '');
  const [deliveryStatus, setDeliveryStatus] = useState(order?.delivery_status || (order?.source === 'website' ? 'pending' : 'delivered'));
  const [statusSaving, setStatusSaving] = useState(null);
  const [statusMessage, setStatusMessage] = useState('');
  const statusRequestRef = useRef(false);
  const [createTracking, setCreateTracking] = useState(false);
  const [linkLoading, setLinkLoading] = useState(false);
  const [linkMessage, setLinkMessage] = useState('');
  const managesDelivery = source === 'website' || order?.tracking_enabled;
  const canEditCustomer = source === 'website' || source === 'pos' || !order?.pancake_order_id;
  const trackingCode = order?.tracking_token
    ? btoa(String.fromCharCode(...(order.tracking_token.slice(0, 16).match(/.{2}/g) || []).map(value => parseInt(value, 16))))
      .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')
    : '';
  const trackingUrl = trackingCode ? `${window.location.origin}/s/${trackingCode}?v=10` : '';
  const handleCreateTracking = async () => {
    setLinkLoading(true);
    setError('');
    try {
      const result = await orderService.createTrackingLink(order._id);
      setDeliveryStatus(result.data.data.order.delivery_status);
      onTrackingCreated(result.data.data.order);
      setLinkMessage('Đã tạo link. Bạn có thể sao chép và gửi cho khách.');
    } catch (err) { setError(err.response?.data?.message || 'Không tạo được link theo dõi.'); }
    finally { setLinkLoading(false); }
  };
  const handleCopyTracking = async () => {
    try { await navigator.clipboard.writeText(trackingUrl); setLinkMessage('Đã sao chép link theo dõi.'); }
    catch { setLinkMessage('Hãy chọn đường link bên dưới và sao chép thủ công.'); }
  };
  const [cancelReason, setCancelReason] = useState(order?.cancelled_reason || '');
  const [posMode, setPosMode] = useState(order?.pos_mode || 'offline');
  const [customerName, setCustomerName] = useState(order?.customer_name || '');
  const [customerPhone, setCustomerPhone] = useState(order?.customer_phone || '');
  const [customerAddress, setCustomerAddress] = useState(order?.customer_address || '');
  const [paymentMethod, setPaymentMethod] = useState(order?.payment_method || '');
  const [shippingMethod, setShippingMethod] = useState(order?.shippingMethod || 'standard');
  const savedCarrierId = inferLegacyCarrier(order);
  const savedCarrier = getShippingCarrier(savedCarrierId);
  const savedTrackingNumber = getTrackingNumber(order);
  const [orderId, setOrderId] = useState(order?.orderId || '');
  const [showConfirmAcceptModal, setShowConfirmAcceptModal] = useState(false);
  const [confirmAcceptLoading, setConfirmAcceptLoading] = useState(false);
  const [autoTotal, setAutoTotal] = useState(!isEdit);
  const [isReplacement, setIsReplacement] = useState(isReplacementMode || order?.is_replacement || false);
  const [isSeeding, setIsSeeding] = useState(isSeedingMode || order?.is_seeding || false);
  const [seedingCost, setSeedingCost] = useState(order?.seeding_cost || 0);
  const [returnCost, setReturnCost] = useState(order?.return_cost || 0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [showProductPicker, setShowProductPicker] = useState(false);
  const [productSearch, setProductSearch] = useState('');
  const [customGroup, setCustomGroup] = useState(order?.custom_group || '');
  const [productGroupFilter, setProductGroupFilter] = useState(order?.custom_group || 'all');
  const [showDepositModal, setShowDepositModal] = useState(false);
  const [requiredDepositAmount, setRequiredDepositAmount] = useState(0);

  const handleStatusChange = async (nextStatus) => {
    if (isCancelledOrder || statusRequestRef.current || loading || linkLoading || confirmAcceptLoading || nextStatus === deliveryStatus) return;
    if (!isEdit) {
      setDeliveryStatus(nextStatus);
      return;
    }
    statusRequestRef.current = true;
    setStatusSaving(nextStatus);
    setStatusMessage('');
    setError('');
    try {
      const result = await orderService.updateDeliveryStatus(order._id, {
        delivery_status: nextStatus,
        ...(nextStatus === 'cancelled' ? { cancelled_reason: cancelReason.trim() || 'Đã huỷ theo yêu cầu' } : {}),
      });
      const updatedOrder = result.data.data;
      setDeliveryStatus(updatedOrder.delivery_status);
      if (nextStatus === 'cancelled') setCancelReason(updatedOrder.cancelled_reason || '');
      if (updatedOrder.status === 'returned') setReturnCost(updatedOrder.return_cost || 0);
      onStatusSaved(updatedOrder);
      setStatusMessage('Đã lưu trạng thái. Trang theo dõi của khách sẽ cập nhật tự động.');
    } catch (err) {
      setError(err.response?.data?.message || 'Không lưu được trạng thái. Vui lòng thử lại.');
    } finally {
      statusRequestRef.current = false;
      setStatusSaving(null);
    }
  };
  const handleStatusClick = (event) => {
    const nextStatus = event.currentTarget.dataset.status;
    if (nextStatus === 'confirmed' && deliveryStatus === 'confirmed') {
      setShowConfirmAcceptModal(true);
    } else {
      handleStatusChange(nextStatus);
    }
  };

  // Xử lý xác nhận chấp nhận đơn hàng và cập nhật mã vận đơn / phí ship
  const handleConfirmAcceptOrder = async ({ shippingCarrier, trackingNumber, trackingUrl, newLogisticsCost, saveDirectly }) => {
    setLogisticsCost(newLogisticsCost);
    setDeliveryStatus('confirmed');

    if (saveDirectly && isEdit) {
      setConfirmAcceptLoading(true);
      try {
        let finalOrderedAt = new Date(orderedAt);
        if (order.ordered_at && orderedAt === new Date(order.ordered_at).toISOString().split('T')[0]) {
          finalOrderedAt = new Date(order.ordered_at);
        }

        const finalPrice = isReplacement ? 0 : isSeeding ? totalPrice : Math.max(source === 'shopee' ? -Infinity : 0, (() => {
          const base = totalPrice - appliedDiscount.amount;
          if (source === 'website') return base + shippingFee;
          return base;
        })());

        const payload = {
          orderId,
          items,
          total_price: finalPrice,
          logistics_cost: newLogisticsCost,
          source,
          pos_mode: source === 'pos' ? posMode : undefined,
          customer_name: canEditCustomer ? customerName : undefined,
          customer_phone: canEditCustomer ? customerPhone : undefined,
          customer_address: canEditCustomer ? customerAddress : undefined,
          custom_group: customGroup,
          payment_method: canEditCustomer ? paymentMethod : undefined,
          shippingMethod,
          shipping_carrier: shippingCarrier,
          tracking_number: trackingNumber,
          tracking_url: trackingUrl,
          delivery_status: 'confirmed',
          note,
          ordered_at: finalOrderedAt,
          is_replacement: isReplacement,
          is_seeding: isSeeding,
          seeding_cost: seedingCost,
          shipping_fee: source === 'website' ? shippingFee : 0,
          discount_amount: appliedDiscount.amount,
          discount_code: appliedDiscount.code
        };

        await orderService.updateOrder(order._id, payload);
        setShowConfirmAcceptModal(false);
        onSave();
      } catch (err) {
        if (err.response?.data?.code === 'INSUFFICIENT_FUND') {
          const amt = err.response.data.requiredAmount || 0;
          setRequiredDepositAmount(amt);
          setShowDepositModal(true);
        } else {
          alert(err.response?.data?.message || 'Có lỗi xảy ra khi cập nhật đơn hàng');
        }
      } finally {
        setConfirmAcceptLoading(false);
      }
    } else {
      setShowConfirmAcceptModal(false);
    }
  };

  // Discount states
  const [discountCodeInput, setDiscountCodeInput] = useState(order?.discount_code || '');
  const [appliedDiscount, setAppliedDiscount] = useState({
    code: order?.discount_code || null,
    amount: order?.discount_amount || 0
  });
  const [couponError, setCouponError] = useState('');
  const [validatingCoupon, setValidatingCoupon] = useState(false);
  const [availableCoupons, setAvailableCoupons] = useState([]);

  useEffect(() => {
    let active = true;
    setAvailableCoupons([]);
    couponService.getCoupons(source).then(res => {
      // Chỉ lấy những mã đang active và còn hạn, còn lượt
      const valid = res.data.data.filter(c => 
        (source === 'website' || (c.type !== 'freeship' && !c.is_website_only)) &&
        c.is_active && new Date() >= new Date(c.start_date) &&
        new Date() <= new Date(c.end_date) && 
        c.used_count < c.quantity
      );
      if (active) setAvailableCoupons(valid);
    }).catch(err => console.error('Failed to load coupons', err));
    return () => { active = false; };
  }, [source]);

  // Tính tổng tự động
  const calcTotal = useCallback(() => {
    return items.reduce((sum, item) => sum + (item.unit_price * item.quantity), 0);
  }, [items]);

  useEffect(() => {
    if (autoTotal) setTotalPrice(calcTotal());
  }, [items, autoTotal, calcTotal]);

  const customProductGroups = useMemo(() => [...new Set(products
    .filter(product => product.product_type === 'custom' && product.custom_group)
    .map(product => product.custom_group))].sort((a, b) => a.localeCompare(b, 'vi')), [products]);
  const customGroupTemplate = useMemo(() => products.find(product => (
    product.product_type === 'custom' && product.custom_group === customGroup
  )), [customGroup, products]);
  const customOtherCost = customGroup
    ? (isEdit && order?.custom_group === customGroup
      ? Number(order.custom_other_cost) || 0
      : Number(customGroupTemplate?.custom_other_cost) || 0)
    : 0;
  const customerPayable = Math.max(0, Number(totalPrice || 0) - Number(appliedDiscount.amount || 0)
    + (source === 'website' ? Number(shippingFee || 0) : 0));
  const actualCustomRevenue = Math.max(0, customerPayable - customOtherCost);

  const productById = useMemo(() => new Map(products.map(product => [String(product._id), product])), [products]);
  const regularOrderItemEntries = useMemo(() => items.map((item, index) => ({ item, index })).filter(entry => productById.get(String(entry.item.product_id))?.product_type !== 'custom'), [items, productById]);
  const customOrderItemGroups = useMemo(() => items.map((item, index) => ({ item, index, product: productById.get(String(item.product_id)) })).filter(entry => entry.product?.product_type === 'custom').reduce((result, entry) => {
    const group = entry.product.custom_group || customGroup || 'Đơn custom';
    if (!result[group]) result[group] = [];
    result[group].push(entry);
    return result;
  }, {}), [customGroup, items, productById]);
  const displayedOrderItemCount = regularOrderItemEntries.length + Object.keys(customOrderItemGroups).length;

  const filteredProducts = useMemo(() => {
    const scopedProducts = ['all', 'sellable'].includes(productGroupFilter)
      ? products.filter(product => product.product_type !== 'custom') : [];
    if (!productSearch) return scopedProducts;
    const term = productSearch.toLowerCase();
    return scopedProducts.filter(p => {
      const matchName = p.name?.toLowerCase().includes(term);
      const matchSku = p.productId?.toLowerCase().includes(term);
      const matchInnerSku = p.skus?.some(sku => sku.sku?.toLowerCase().includes(term));
      return matchName || matchSku || matchInnerSku;
    });
  }, [products, productSearch, productGroupFilter]);

  const filteredCustomGroups = useMemo(() => customProductGroups.map(group => ({ group, products: products.filter(product => product.product_type === 'custom' && product.custom_group === group) })).filter(entry => {
    if (productGroupFilter === 'sellable') return false;
    if (productGroupFilter !== 'all' && productGroupFilter !== entry.group) return false;
    if (!productSearch) return true;
    const term = productSearch.toLowerCase();
    return entry.group.toLowerCase().includes(term) || entry.products.some(product => product.name?.toLowerCase().includes(term) || product.productId?.toLowerCase().includes(term));
  }), [customProductGroups, productGroupFilter, productSearch, products]);

  // Thêm sản phẩm / SKU vào đơn hàng
  const handlePickProduct = (product, sku = null) => {
    if (product.product_type === 'custom' && product.custom_group) {
      setCustomGroup(product.custom_group);
      setProductGroupFilter(product.custom_group);
    }
    const unit_price = sku ? (sku.price || product.base_price || 0) : (product.base_price || 0);
    const unit_cost = sku ? (sku.cost || product.base_cost || 0) : (product.base_cost || 0);
    const sku_label = sku
      ? sku.combination?.map(optId => {
        for (const g of product.variant_groups || []) {
          const opt = g.options.find(o => o.id === optId);
          if (opt) return opt.label;
        }
        return optId;
      }).join(' - ') || ''
      : '';

    // Kiểm tra đã có trong đơn chưa
    const existing = items.findIndex(i =>
      i.product_id === product._id && (sku ? i.sku_id === sku.id : !i.sku_id)
    );

    if (existing >= 0) {
      const newItems = [...items];
      newItems[existing].quantity += 1;
      setItems(newItems);
    } else {
      setItems(prev => [...prev, {
        product_id: product._id,
        productId: product.productId,
        product_name: product.name,
        product_image: product.image || null,
        sku_id: sku ? sku.id : null,
        sku_label,
        unit_price,
        unit_cost,
        quantity: 1,
      }]);
    }
    setShowProductPicker(false);
  };

  const handlePickCustomGroup = (group, groupProducts) => {
    const groupIds = new Set(groupProducts.map(product => String(product._id)));
    const grossValue = groupProducts.reduce((sum, product) => sum + (Number(product.base_price) || 0) * Math.max(1, Number(product.custom_quantity) || 1), 0);
    const settings = groupProducts[0] || {};
    const configuredDiscount = settings.custom_discount_type === 'percent'
      ? grossValue * Math.min(100, Math.max(0, Number(settings.custom_discount_value) || 0)) / 100
      : settings.custom_discount_type === 'fixed' ? Math.min(grossValue, Math.max(0, Number(settings.custom_discount_value) || 0)) : 0;
    setCustomGroup(group);
    setProductGroupFilter(group);
    setItems(current => {
      const retained = current.filter(item => !groupIds.has(String(item.product_id)));
      return [...retained, ...groupProducts.map(product => {
        const existing = current.find(item => String(item.product_id) === String(product._id) && !item.sku_id);
        return existing ? { ...existing, quantity: Math.max(1, Number(product.custom_quantity) || 1) } : { product_id: product._id, productId: product.productId, product_name: product.name, product_image: product.image || null, sku_id: null, sku_label: '', unit_price: product.base_price || 0, unit_cost: product.base_cost || 0, quantity: Math.max(1, Number(product.custom_quantity) || 1) };
      })];
    });
    setAppliedDiscount({ code: null, amount: configuredDiscount });
    setShowProductPicker(false);
  };

  const removeCustomOrderGroup = group => {
    const ids = new Set(products.filter(product => product.product_type === 'custom' && product.custom_group === group).map(product => String(product._id)));
    setItems(current => current.filter(item => !ids.has(String(item.product_id))));
    if (customGroup === group) setCustomGroup('');
    setAppliedDiscount({ code: null, amount: 0 });
  };

  const handleQtyChange = (idx, val) => {
    const newItems = [...items];
    newItems[idx].quantity = Math.max(1, Number(val));
    setItems(newItems);
    setAppliedDiscount({ code: null, amount: 0 }); // Reset discount when changing items
  };

  const handleRemoveItem = (idx) => {
    setItems(items.filter((_, i) => i !== idx));
    setAppliedDiscount({ code: null, amount: 0 });
  };

  const handleApplyCoupon = async () => {
    if (!discountCodeInput.trim()) {
      setAppliedDiscount({ code: null, amount: 0 });
      setCouponError('');
      return;
    }
    setValidatingCoupon(true);
    setCouponError('');
    try {
      const res = await couponService.validateCoupon(discountCodeInput, items, totalPrice, source === 'website' ? shippingFee : 0, source);
      const data = res.data.data;
      setAppliedDiscount({ code: data.code, amount: data.discount_amount });
    } catch (err) {
      setCouponError(err.response?.data?.message || 'Mã giảm giá không hợp lệ');
      setAppliedDiscount({ code: null, amount: 0 });
    } finally {
      setValidatingCoupon(false);
    }
  };

  const handleSubmit = async (e, withTracking = createTracking) => {
    e.preventDefault();
    if (loading || statusRequestRef.current) return;
    setCreateTracking(withTracking);
    if (!isSeeding && items.length === 0) { setError('Vui lòng thêm ít nhất 1 sản phẩm'); return; }
    if (!source) { setError('Vui lòng chọn kênh bán hàng'); return; }
    if (canEditCustomer && !['shopee', 'tiktok'].includes(source) && !isSeeding && !isReplacement && !paymentMethod) {
      setError('Vui lòng chọn hình thức thanh toán');
      return;
    }
    setError('');
    setLoading(true);
    try {
      let finalOrderedAt = new Date(orderedAt);
      if (isEdit && order.ordered_at && orderedAt === new Date(order.ordered_at).toISOString().split('T')[0]) {
        finalOrderedAt = new Date(order.ordered_at);
      } else if (!isEdit && orderedAt === today()) {
        finalOrderedAt = new Date();
      }

      // Tính final total_price (số tiền khách phải trả)
      // Website: tiền hàng + shipping_fee - discount (logistics_cost không cộng vào khách trả)
      // Non-website: logistics_cost là chi phí shop, không nằm trong tiền khách trả.
      const finalPrice = isReplacement ? 0 : isSeeding ? totalPrice : Math.max(source === 'shopee' ? -Infinity : 0, (() => {
        const base = totalPrice - appliedDiscount.amount;
        if (source === 'website') return base + shippingFee;
        // Phí vận chuyển ngoài website do shop chịu.
        return base;
      })());

      const payload = { 
        orderId: orderId.trim() || undefined,
        items, 
        total_price: finalPrice, 
        logistics_cost: logisticsCost, 
        source, 
        pos_mode: source === 'pos' ? posMode : undefined,
        customer_name: canEditCustomer ? customerName : undefined,
        customer_phone: canEditCustomer ? customerPhone : undefined,
        customer_address: canEditCustomer ? customerAddress : undefined,
        custom_group: customGroup,
        payment_method: canEditCustomer ? (paymentMethod || 'cash') : undefined,
        shippingMethod, 
        delivery_status: managesDelivery ? deliveryStatus : undefined,
        cancelled_reason: (managesDelivery && deliveryStatus === 'cancelled') ? cancelReason : undefined,
        note, 
        ordered_at: finalOrderedAt, 
        is_replacement: isReplacement,
        is_seeding: isSeeding,
        seeding_cost: seedingCost,
        shipping_fee: source === 'website' ? shippingFee : 0,
        discount_amount: appliedDiscount.amount,
        discount_code: appliedDiscount.code,
        return_cost: (isEdit && order?.status === 'returned') ? returnCost : undefined
      };
      
      if (isEdit) {
        await orderService.updateOrder(order._id, payload);
        onSave();
      } else {
        const result = await orderService.createOrder({ ...payload, orderId: orderId.trim() || undefined, create_tracking_link: withTracking });
        onSave(result.data.data, { keepOpen: withTracking });
      }
    } catch (err) {
      if (err.response?.data?.code === 'INSUFFICIENT_FUND') {
        const amt = err.response.data.requiredAmount || 0;
        setRequiredDepositAmount(amt);
        setShowDepositModal(true);
      } else {
        setError(err.response?.data?.message || 'Có lỗi xảy ra');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleDepositSuccess = () => {
    setShowDepositModal(false);
    setError('');
    // Automatically submit again after successful deposit
    handleSubmit(new Event('submit'));
  };

  const isReturned = order?.status === 'returned' || order?.delivery_status === 'returned';
  const isReturning = order?.delivery_status === 'returning';

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center z-50 p-2 sm:p-4">
      <div className="bg-white rounded-3xl shadow-2xl w-full max-w-[1020px] max-h-[92vh] flex flex-col overflow-hidden border border-stone-100 animate-[fadeIn_0.15s_ease]">
        {/* Header */}
        <div className="px-6 py-4 border-b border-stone-200/80 flex items-center justify-between bg-white shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-on-primary-container to-[#6B3530] text-white flex items-center justify-center shadow-xs shadow-primary/20">
              <span className="material-symbols-outlined text-[24px]">
                {isReplacementMode ? 'local_shipping' : isSeedingMode ? 'campaign' : 'receipt_long'}
              </span>
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-[17px] sm:text-[18px] font-bold text-stone-900">
                  {isEdit
                    ? (isReplacementMode ? 'Chi tiết Đơn Giao Bù' : isSeedingMode ? 'Chi tiết Đơn Seeding' : 'Chi tiết & Chỉnh sửa Đơn Hàng')
                    : (isReplacementMode ? 'Tạo Đơn Giao Bù Mới' : isSeedingMode ? 'Tạo Đơn Seeding Mới' : 'Tạo Đơn Hàng Mới')}
                </h2>
                {isEdit && (
                  <span className="font-mono text-[13px] font-bold text-primary bg-blue-50 px-2.5 py-0.5 rounded-lg border border-blue-200 shadow-2xs">
                    #{orderId || order.orderId}
                  </span>
                )}
                {shippingMethod === 'express' && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-gradient-to-r from-orange-500 to-amber-500 text-white text-[11px] font-black uppercase tracking-wider shadow-xs shadow-orange-300 animate-pulse">
                    <span className="material-symbols-outlined text-[13px]">bolt</span>
                    HỎA TỐC 4H
                  </span>
                )}
                {isEdit && order.status === 'returned' && (
                  <span className="text-[11px] font-bold bg-amber-100 text-amber-800 border border-amber-300 px-2.5 py-0.5 rounded-full">
                    ✕ Bị hoàn
                  </span>
                )}
              </div>
              <p className="text-[12px] text-stone-500 mt-0.5">
                {isEdit ? `Thời gian đặt: ${formatDate(order.ordered_at)} • Cập nhật thông tin đơn hàng` : 'Nhập thông tin sản phẩm và giao nhận để tạo đơn'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {isEdit && (
              <button
                type="button"
                onClick={() => printInvoice({
                  ...order,
                  orderId: orderId || order.orderId,
                  customer_name: customerName || order.customer_name,
                  customer_phone: customerPhone || order.customer_phone,
                  customer_address: customerAddress || order.customer_address,
                  shippingMethod: shippingMethod || order.shippingMethod,
                  payment_method: paymentMethod || order.payment_method,
                  source: source || order.source,
                  total_price: isReplacement ? 0 : isSeeding ? totalPrice : Math.max(source === 'shopee' ? -Infinity : 0, (() => {
                    const base = totalPrice - appliedDiscount.amount;
                    if (source === 'website') return base + shippingFee;
                    return base;
                  })()),
                  shipping_fee: source === 'website' ? shippingFee : (order.shipping_fee || 0),
                  logistics_cost: logisticsCost,
                  discount_amount: appliedDiscount.amount,
                  discount_code: appliedDiscount.code,
                  items: items.length > 0 ? items : order.items,
                  note: note !== undefined ? note : order.note
                })}
                className="px-3 py-1.5 rounded-xl border border-stone-200 bg-white hover:bg-stone-50 text-stone-700 text-xs font-bold transition-all flex items-center gap-1.5 shadow-2xs cursor-pointer"
                title="In hóa đơn bán hàng / phiếu xuất kho"
              >
                <span className="material-symbols-outlined text-[18px] text-primary">print</span>
                <span className="hidden sm:inline">In Hóa Đơn</span>
              </button>
            )}
            <button
              disabled={Boolean(statusSaving)}
              onClick={onClose}
              className="p-1.5 rounded-xl text-stone-400 hover:text-stone-700 hover:bg-stone-100 transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-[22px]">close</span>
            </button>
          </div>
        </div>

        {/* Priority Express Banner (Nếu là đơn hỏa tốc) */}
        {shippingMethod === 'express' && (
          <div className="px-6 py-2.5 bg-gradient-to-r from-orange-500/15 via-amber-500/10 to-orange-500/5 border-b border-orange-200 flex items-center justify-between gap-3 animate-[fadeIn_0.2s_ease]">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-gradient-to-tr from-orange-500 to-amber-500 text-white flex items-center justify-center shrink-0 shadow-xs shadow-orange-300">
                <span className="material-symbols-outlined text-[18px]">bolt</span>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[11px] font-black uppercase tracking-wider text-orange-800 bg-orange-100 px-2 py-0.5 rounded border border-orange-300">
                  ĐƠN GIAO HỎA TỐC 4H
                </span>
                <span className="text-[12px] font-semibold text-orange-800">
                  Đơn hàng ưu tiên đặc biệt — Cần đóng gói & bàn giao shipper xuất kho trong ngày!
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Modal Body - 2 Columns Layout */}
        <div className="flex-1 overflow-y-auto p-6 bg-stone-50/50">
          {isCancelledOrder && (
            <div className="mb-5 p-3.5 bg-stone-100 border border-stone-300 text-stone-700 rounded-xl text-sm font-medium flex items-center gap-2.5">
              <span className="material-symbols-outlined text-[20px] text-stone-500">lock</span>
              <span>Đơn hàng đã huỷ — không thể chỉnh sửa thông tin, chỉ có thể xem hoặc xoá đơn.</span>
            </div>
          )}
          {error && (
            <div className="mb-5 p-3.5 bg-red-50 border border-red-200 text-red-700 rounded-xl text-sm font-medium flex items-center gap-2">
              <span className="material-symbols-outlined text-[18px]">error</span>
              {error}
            </div>
          )}

          <fieldset disabled={isCancelledOrder} className={isCancelledOrder ? 'pointer-events-none opacity-85' : ''}>
          {/* ═══════════ FULL WIDTH: TIẾN TRÌNH TRẠNG THÁI GIAO HÀNG (ĐƠN WEBSITE) ═══════════ */}
          {isEdit && !order.pancake_order_id && (
            <section className="mb-5 rounded-2xl border border-blue-100 bg-white p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div><h3 className="flex items-center gap-2 text-sm font-bold text-stone-800"><span aria-hidden="true" className="material-symbols-outlined text-primary">link</span>Link theo dõi đơn hàng</h3><p className="mt-1 text-xs text-stone-500">Khách mở link để xem tiến trình giao hàng, không cần đăng nhập.</p></div>
                {trackingUrl ? <div className="flex gap-2"><button type="button" onClick={handleCopyTracking} className="cursor-pointer rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-white hover:bg-blue-800">Sao chép link</button><a href={trackingUrl} target="_blank" rel="noopener noreferrer" className="rounded-lg border border-stone-200 px-3 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50">Mở trang</a></div>
                  : <button type="button" onClick={handleCreateTracking} disabled={linkLoading || loading || Boolean(statusSaving)} className="cursor-pointer rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-white disabled:opacity-40">{linkLoading ? 'Đang tạo…' : 'Tạo link theo dõi'}</button>}
              </div>
              {trackingUrl && <input aria-label="Đường link theo dõi đơn hàng" readOnly value={trackingUrl} onFocus={e => e.target.select()} className="mt-3 w-full rounded-lg border border-blue-100 bg-blue-50/50 px-3 py-2 text-xs text-blue-800" />}
              {linkMessage && <p role="status" className="mt-2 text-xs text-emerald-700">{linkMessage}</p>}
            </section>
          )}
          {managesDelivery && (() => {
            // Hàm kiểm tra tính hợp lệ khi ép buộc chuyển trạng thái tuần tự
            const checkStatusAvailability = (targetVal) => {
              if (targetVal === deliveryStatus) {
                return { allowed: true, isCurrent: true, isCompleted: false, isNext: false, reason: 'Trạng thái hiện tại' };
              }

              // Đơn đã giao thành công hoặc đã huỷ thì khoá toàn bộ thao tác đổi
              if (deliveryStatus === 'delivered' || deliveryStatus === 'cancelled' || deliveryStatus === 'returned' || isReturned) {
                return { allowed: false, isCurrent: false, isCompleted: false, isNext: false, reason: 'Đơn hàng đã hoàn tất chu trình, không thể thay đổi' };
              }

              const MAIN_STEPS = ['pending', 'confirmed', 'shipping', 'delivered'];
              const currentIdx = MAIN_STEPS.indexOf(deliveryStatus);
              const targetIdx = MAIN_STEPS.indexOf(targetVal);

              // 1. Đối với 4 bước chính tuần tự:
              if (targetIdx !== -1) {
                // Nếu đang ở trạng thái 'failed': chỉ được phép chuyển sang 'shipping' để giao lại
                if (deliveryStatus === 'failed') {
                  const allowed = targetVal === 'shipping';
                  return { 
                    allowed, 
                    isCurrent: false, 
                    isCompleted: false, 
                    isNext: allowed, 
                    reason: allowed ? 'Bấm để giao hàng lại lần 2' : 'Cần giao lại trước khi hoàn thành' 
                  };
                }

                // Bước kế tiếp liền kề (Bắt buộc tuần tự tiến)
                if (targetIdx === currentIdx + 1) {
                  return { allowed: true, isCurrent: false, isCompleted: false, isNext: true, reason: 'Bước tiếp theo hợp lệ' };
                }

                // Bước đã hoàn thành trong quá khứ (< currentIdx)
                if (targetIdx < currentIdx) {
                  // Cho phép hoàn tác duy nhất từ confirmed về pending khi chưa bàn giao shipper
                  const canRollback = deliveryStatus === 'confirmed' && targetVal === 'pending';
                  return { 
                    allowed: canRollback, 
                    isCurrent: false, 
                    isCompleted: true, 
                    isNext: false, 
                    reason: canRollback ? 'Bấm để hoàn lại bước Chờ xác nhận' : 'Giai đoạn này đã hoàn thành' 
                  };
                }

                // Bước nhảy cóc trong tương lai (> currentIdx + 1) -> CẤM
                return { 
                  allowed: false, 
                  isCurrent: false, 
                  isCompleted: false, 
                  isNext: false, 
                  reason: `Bắt buộc phải qua bước "${MAIN_STEPS[currentIdx + 1] === 'confirmed' ? 'Đã chấp nhận' : MAIN_STEPS[currentIdx + 1] === 'shipping' ? 'Đang giao hàng' : 'Giao thành công'}" trước!` 
                };
              }

              // 2. Nếu target là 'failed' (Giao thất bại):
              if (targetVal === 'failed') {
                const allowed = deliveryStatus === 'shipping';
                return { 
                  allowed, 
                  isCurrent: false, 
                  isCompleted: false, 
                  isNext: false, 
                  reason: allowed ? 'Đánh dấu giao hàng không thành công' : 'Chỉ có thể ghi nhận thất bại khi đơn đang trên đường giao hàng' 
                };
              }

              // 3. Nếu target là 'cancelled' (Đã huỷ):
              if (targetVal === 'cancelled') {
                const isLocked = deliveryStatus === 'shipping' || deliveryStatus === 'delivered' || (order && (order.delivery_status === 'shipping' || order.delivery_status === 'delivered'));
                return { 
                  allowed: !isLocked, 
                  isCurrent: false, 
                  isCompleted: false, 
                  isNext: false, 
                  reason: isLocked ? 'Không thể huỷ đơn khi đã bàn giao shipper hoặc đã giao thành công' : 'Huỷ đơn hàng' 
                };
              }

              return { allowed: false, isCurrent: false, isCompleted: false, isNext: false };
            };

            return (
              <div className="relative rounded-2xl p-5 sm:p-6 border-2 border-amber-400/90 bg-gradient-to-br from-amber-50/60 via-white to-amber-50/20 shadow-[0_6px_25px_-5px_rgba(245,158,11,0.18)] space-y-4 overflow-hidden mb-6">
                {/* Decorative Corner Tag / Marker */}
                <div className="absolute top-0 right-0">
                  <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-bl-2xl bg-gradient-to-r from-amber-500 to-orange-500 text-white text-[11px] font-mono font-bold tracking-wider uppercase shadow-xs">
                    <span className="w-2 h-2 rounded-full bg-white animate-ping"></span>
                    {source === 'website' ? 'Ưu Tiên Xử Lý • Đơn Website' : 'Đơn có link theo dõi'}
                  </span>
                </div>

                {/* Header Khối Trạng thái */}
                <div className="pb-3 border-b border-amber-200/60 pr-32">
                  <div className="flex items-center gap-2.5 mb-1">
                    <span className="w-8 h-8 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-800 shrink-0">
                      <span className="material-symbols-outlined text-[20px]">alt_route</span>
                    </span>
                    <h3 className="text-[14px] sm:text-[15px] font-black uppercase tracking-wider text-stone-900">
                      Tiến Trình Giao Hàng
                    </h3>
                  </div>
                  <p className="text-[12px] text-stone-600 font-medium">
                    {isEdit ? 'Bấm vào bước tiếp theo để chuyển và lưu trạng thái ngay.' : 'Trạng thái sẽ được lưu khi tạo đơn hàng.'}
                  </p>
                  {(statusSaving || statusMessage) && <p role="status" className={`mt-2 flex items-center gap-1.5 text-xs font-semibold ${statusSaving ? 'text-blue-700' : 'text-emerald-700'}`}><span aria-hidden="true" className={`material-symbols-outlined text-base ${statusSaving ? 'animate-spin' : ''}`}>{statusSaving ? 'progress_activity' : 'check_circle'}</span>{statusSaving ? 'Đang lưu trạng thái…' : statusMessage}</p>}
                </div>

                {/* Status Indicator Banner (Mô tả hành động của trạng thái hiện tại) */}
                <div className={`p-3 rounded-xl border flex items-center justify-between gap-3 text-[12.5px] transition-colors ${
                  deliveryStatus === 'pending'
                    ? 'bg-amber-100/70 border-amber-300 text-amber-950'
                    : deliveryStatus === 'confirmed'
                    ? 'bg-blue-100/70 border-blue-300 text-blue-950'
                    : deliveryStatus === 'shipping'
                    ? 'bg-indigo-100/70 border-indigo-300 text-indigo-950'
                    : deliveryStatus === 'delivered'
                    ? 'bg-emerald-100/70 border-emerald-300 text-emerald-950'
                    : deliveryStatus === 'returning'
                    ? 'bg-orange-100/70 border-orange-300 text-orange-950'
                    : deliveryStatus === 'failed'
                    ? 'bg-rose-100/70 border-rose-300 text-rose-950'
                    : 'bg-stone-200/70 border-stone-300 text-stone-800'
                }`}>
                  <div className="flex items-center gap-2.5 font-medium truncate">
                    <span className={`w-2.5 h-2.5 rounded-full shrink-0 animate-pulse ${
                      deliveryStatus === 'pending' ? 'bg-amber-600' :
                      deliveryStatus === 'confirmed' ? 'bg-blue-600' :
                      deliveryStatus === 'shipping' ? 'bg-indigo-600' :
                      deliveryStatus === 'delivered' ? 'bg-emerald-600' :
                      deliveryStatus === 'returning' ? 'bg-orange-600' :
                      deliveryStatus === 'failed' ? 'bg-rose-600' : 'bg-stone-600'
                    }`}></span>
                    <span className="font-bold">Trạng thái hiện tại:</span>
                    <span className="truncate">
                      {deliveryStatus === 'pending' && 'Khách vừa đặt — Cần admin kiểm tra và duyệt đơn để xuất kho'}
                      {deliveryStatus === 'confirmed' && 'Đã duyệt đơn — Đang đóng gói sản phẩm và chuẩn bị gọi shipper'}
                      {deliveryStatus === 'shipping' && 'Đang giao hàng — Đơn vị vận chuyển đang giao tới tay khách hàng'}
                      {deliveryStatus === 'delivered' && 'Giao thành công — Khách đã nhận hàng & hoàn tất đơn'}
                      {deliveryStatus === 'returning' && 'Đang hoàn hàng — Đơn vị vận chuyển đang chuyển hàng về shop'}
                      {deliveryStatus === 'returned' && 'Đã hoàn hàng — Hàng đã về shop, kho và doanh thu đã được cập nhật'}
                      {deliveryStatus === 'failed' && 'Giao thất bại — Khách không nhận hoặc sự cố giao vận (chuẩn bị chuyển hoàn kho)'}
                      {deliveryStatus === 'cancelled' && 'Đã huỷ đơn — Đã hoàn trả lại số lượng nguyên liệu về kho'}
                    </span>
                  </div>
                </div>

                {/* TẦNG 1: Quy trình giao hàng chính 4 bước (Full-width Stepper với logic ép buộc tuần tự) */}
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <label className="block text-[11px] font-bold text-stone-600 uppercase tracking-wider">
                      Quy trình vận chuyển chính (4 Giai đoạn tuần tự)
                    </label>
                    <span className="text-[11px] font-medium text-amber-900 bg-amber-100/70 border border-amber-300/60 px-2.5 py-0.5 rounded-full flex items-center gap-1 shadow-2xs">
                      <span className="material-symbols-outlined text-[13px]">lock_clock</span>
                      Bắt buộc bấm tuần tự từng bước
                    </span>
                  </div>

                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                    {[
                      { step: '01', val: 'pending', label: 'Chờ xác nhận', desc: 'Chờ kiểm tra đơn', icon: 'hourglass_empty', activeColor: 'bg-amber-500 border-amber-600 text-white shadow-md ring-2 ring-amber-300' },
                      { step: '02', val: 'confirmed', label: 'Đã chấp nhận', desc: 'Đã duyệt & soạn hàng', icon: 'inventory_2', activeColor: 'bg-blue-600 border-blue-700 text-white shadow-md ring-2 ring-blue-300' },
                      { step: '03', val: 'shipping', label: 'Đang giao hàng', desc: 'Shipper đang giao', icon: 'local_shipping', activeColor: 'bg-indigo-600 border-indigo-700 text-white shadow-md ring-2 ring-indigo-300' },
                      { step: '04', val: 'delivered', label: 'Giao thành công', desc: 'Khách đã nhận', icon: 'check_circle', activeColor: 'bg-emerald-600 border-emerald-700 text-white shadow-md ring-2 ring-emerald-300' },
                    ].map(st => {
                      const statusInfo = checkStatusAvailability(st.val);
                      const isSelected = statusInfo.isCurrent;
                      const isAllowed = statusInfo.allowed;
                      const isCompleted = statusInfo.isCompleted;
                      const isNext = statusInfo.isNext;

                      return (
                        <button
                          key={st.val}
                          type="button"
                          disabled={Boolean(statusSaving) || loading || linkLoading || confirmAcceptLoading || (!isAllowed && (!isSelected || st.val !== 'confirmed'))}
                          data-status={st.val}
                          onClick={handleStatusClick}
                          title={statusInfo.reason || ''}
                          className={`p-3.5 rounded-2xl border text-left transition-all flex flex-col justify-between min-h-[86px] relative group ${
                            isSelected
                              ? `${st.activeColor} scale-[1.02] ${st.val === 'confirmed' ? 'cursor-pointer ring-offset-2' : 'cursor-default'}`
                              : isNext
                              ? 'bg-white border-blue-500 ring-2 ring-blue-400/50 text-stone-900 hover:bg-blue-50/60 hover:shadow-md cursor-pointer animate-[pulse_2.5s_infinite]'
                              : isCompleted
                              ? 'bg-emerald-50/50 border-emerald-200/80 text-emerald-900 cursor-pointer hover:bg-emerald-100/60'
                              : 'opacity-40 bg-stone-100/80 border-stone-200 text-stone-400 cursor-not-allowed'
                          }`}
                        >
                          <div className="flex items-center justify-between w-full mb-1.5">
                            <span className={`text-[11px] font-mono font-bold flex items-center gap-1 ${
                              isSelected ? 'text-white/90' : isCompleted ? 'text-emerald-700' : isNext ? 'text-blue-600' : 'text-stone-400'
                            }`}>
                              #{st.step}
                            </span>

                            {isSelected ? (
                              <span className="material-symbols-outlined text-[20px] text-white">{st.icon}</span>
                            ) : isNext ? (
                              <span className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-blue-100 text-blue-700 text-[10px] font-bold">
                                <span>Tiếp theo</span>
                                <span className="material-symbols-outlined text-[12px]">arrow_forward</span>
                              </span>
                            ) : isCompleted ? (
                              <span className="material-symbols-outlined text-[18px] text-emerald-600">task_alt</span>
                            ) : (
                              <span className="material-symbols-outlined text-[17px] text-stone-400">lock</span>
                            )}
                          </div>

                          <div>
                            <p className="text-[13px] font-black leading-tight mb-0.5 flex items-center justify-between">
                              <span>{st.label}</span>
                              {isSelected && (
                                <span className="text-[9.5px] font-bold px-1.5 py-0.5 rounded bg-white/25 text-white uppercase flex items-center gap-0.5">
                                  {st.val === 'confirmed' ? (
                                    <>
                                      <span className="material-symbols-outlined text-[11px]">edit</span>
                                      Sửa mã / phí
                                    </>
                                  ) : 'Hiện tại'}
                                </span>
                              )}
                            </p>
                            <p className={`text-[10.5px] ${
                              isSelected ? 'text-white/80' : isCompleted ? 'text-emerald-700/80' : isNext ? 'text-blue-700 font-medium' : 'text-stone-400'
                            }`}>
                              {isSelected && st.val === 'confirmed'
                                ? `Mã: #${orderId || order?.orderId} • Phí: ${logisticsCost ? formatPrice(logisticsCost) : '0đ'}`
                                : (!isAllowed && !isSelected && !isCompleted ? 'Chưa thể chuyển' : st.desc)}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* TẦNG 2: Xử lý ngoại lệ / Huỷ đơn */}
                <div className="pt-3.5 border-t border-amber-200/50">
                  <label className="block text-[11px] font-bold text-stone-600 mb-2 uppercase tracking-wider">
                    Trường hợp ngoại lệ / Sự cố
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {/* Nút Giao thất bại */}
                    {(() => {
                      const failedInfo = checkStatusAvailability('failed');
                      const isSelected = failedInfo.isCurrent;
                      const isAllowed = failedInfo.allowed;

                      return (
                        <button
                          type="button"
                          disabled={!isAllowed || Boolean(statusSaving) || loading || linkLoading || confirmAcceptLoading}
                          data-status="failed"
                          onClick={handleStatusClick}
                          title={failedInfo.reason || ''}
                          className={`p-3 rounded-2xl border text-left transition-all flex items-center gap-3 ${
                            isSelected
                              ? 'bg-rose-600 border-rose-700 text-white shadow-md ring-2 ring-rose-300 font-bold cursor-default'
                              : isAllowed
                              ? 'bg-white border-stone-200 text-stone-700 hover:border-rose-400 hover:bg-rose-50/40 hover:shadow-xs cursor-pointer'
                              : 'opacity-40 bg-stone-100/80 border-stone-200 text-stone-400 cursor-not-allowed'
                          }`}
                        >
                          <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                            isSelected ? 'bg-white/20 text-white' : isAllowed ? 'bg-rose-50 text-rose-500' : 'bg-stone-200 text-stone-400'
                          }`}>
                            <span className="material-symbols-outlined text-[19px]">
                              {isAllowed || isSelected ? 'cancel' : 'lock'}
                            </span>
                          </div>
                          <div>
                            <div className="flex items-center gap-1.5">
                              <p className="text-[12.5px] font-bold">Giao thất bại</p>
                              {!isAllowed && !isSelected && (
                                <span className="text-[10px] text-stone-400 font-normal">(chỉ khi đang giao)</span>
                              )}
                            </div>
                            <p className={`text-[11px] ${isSelected ? 'text-white/85' : 'text-stone-400'}`}>
                              Khách không nhận / chuyển hoàn kho
                            </p>
                          </div>
                        </button>
                      );
                    })()}

                    {/* Nút Đã huỷ đơn hàng */}
                    {(() => {
                      const cancelInfo = checkStatusAvailability('cancelled');
                      const isSelected = cancelInfo.isCurrent;
                      const isAllowed = cancelInfo.allowed;

                      return (
                        <button
                          type="button"
                          disabled={!isAllowed || Boolean(statusSaving) || loading || linkLoading || confirmAcceptLoading}
                          data-status="cancelled"
                          onClick={handleStatusClick}
                          title={cancelInfo.reason || ''}
                          className={`p-3 rounded-2xl border text-left transition-all flex items-center gap-3 ${
                            isSelected
                              ? 'bg-stone-800 border-stone-900 text-white shadow-md ring-2 ring-stone-400 font-bold cursor-default'
                              : isAllowed
                              ? 'bg-white border-stone-200 text-stone-700 hover:border-stone-500 hover:bg-stone-100 hover:shadow-xs cursor-pointer'
                              : 'opacity-40 bg-stone-100/80 border-stone-200 text-stone-400 cursor-not-allowed'
                          }`}
                        >
                          <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                            isSelected ? 'bg-white/20 text-white' : isAllowed ? 'bg-stone-100 text-stone-600' : 'bg-stone-200 text-stone-400'
                          }`}>
                            <span className="material-symbols-outlined text-[19px]">
                              {isAllowed || isSelected ? 'block' : 'lock'}
                            </span>
                          </div>
                          <div>
                            <div className="flex items-center gap-1.5">
                              <p className="text-[12.5px] font-bold">Đã huỷ đơn hàng</p>
                              {!isAllowed && !isSelected && (
                                <span className="text-[10px] text-stone-400 font-normal">(đang ship không thể huỷ)</span>
                              )}
                            </div>
                            <p className={`text-[11px] ${isSelected ? 'text-white/85' : 'text-stone-400'}`}>
                              Tự động hoàn trả nguyên liệu về kho
                            </p>
                          </div>
                        </button>
                      );
                    })()}
                  </div>

                  {/* Khối lý do huỷ đơn */}
                  {['pending', 'confirmed', 'cancelled'].includes(deliveryStatus) && (
                    <div className="mt-3 p-3.5 bg-red-50 border border-red-200 rounded-xl space-y-1.5 animate-[fadeIn_0.15s_ease]">
                      <label className="block text-[11.5px] font-bold text-red-700">Lý do huỷ đơn {deliveryStatus !== 'cancelled' && '(nếu có)'}</label>
                      <input
                        type="text"
                        readOnly={isEdit && deliveryStatus === 'cancelled'}
                        disabled={Boolean(statusSaving)}
                        value={cancelReason}
                        onChange={e => setCancelReason(e.target.value)}
                        placeholder="VD: Khách đổi ý, hết hàng, không liên lạc được..."
                        className="w-full border border-red-200 rounded-lg px-3.5 py-2 text-[13px] bg-white focus:outline-none focus:border-red-400"
                      />
                      <p className="text-[10.5px] text-stone-500">
                        * Tự động hoàn trả nguyên liệu của đơn hàng vào kho khi chuyển sang "Đã huỷ".
                      </p>
                    </div>
                  )}
                </div>
              </div>
            );
          })()}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* ═══════════ CỘT TRÁI (5/12): THÔNG TIN ĐƠN, KHÁCH HÀNG & GIAO VẬN ═══════════ */}
            <div className="lg:col-span-5 space-y-4">
              {/* Card 1: Nguồn đơn & Mã đơn & Thời gian */}
              <div className="bg-white rounded-2xl p-4 sm:p-5 border border-stone-200/90 shadow-2xs space-y-4">
                <div className="flex items-center justify-between pb-2 border-b border-stone-100">
                  <h3 className="text-[13px] font-bold uppercase tracking-wider text-stone-700 flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-[18px] text-primary">storefront</span>
                    Thông tin đơn hàng
                  </h3>
                  <span className="text-[11px] text-stone-400">Kênh bán & Thời gian</span>
                </div>

                {/* Mã đơn hàng (khi tạo mới) */}
                {!isEdit && (
                  <div>
                    <label className="block text-[12px] font-bold text-stone-700 mb-1.5">
                      Mã đơn hàng
                      <span className="ml-1.5 text-[11px] font-normal text-stone-400">(để trống để tự sinh ngẫu nhiên)</span>
                    </label>
                    <input
                      type="text"
                      value={orderId}
                      onChange={e => setOrderId(e.target.value.toUpperCase())}
                      placeholder="VD: DH-982341..."
                      maxLength={30}
                      className="w-full border border-stone-200 rounded-xl px-3.5 py-2 text-[14px] font-mono font-bold text-stone-800 bg-stone-50/40 focus:bg-white focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                    />
                  </div>
                )}

                {/* Chọn nguồn đơn hàng */}
                <div>
                  <label className="block text-[12px] font-bold text-stone-700 mb-2">Kênh bán hàng *</label>
                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5">
                    {[
                      { id: 'shopee', label: 'Shopee', color: 'hover:border-[#ee4d2d]' },
                      { id: 'tiktok', label: 'TikTok', color: 'hover:border-black' },
                      { id: 'website', label: 'Website', color: 'hover:border-blue-500' },
                      { id: 'pos', label: 'POS Quầy', color: 'hover:border-emerald-500' },
                      { id: 'facebook', label: 'Facebook', color: 'hover:border-blue-600' },
                      { id: 'instagram', label: 'Instagram', color: 'hover:border-pink-500' },
                      { id: 'khác', label: 'Khác', color: 'hover:border-stone-400' },
                    ].map(src => {
                      const isSelected = source === src.id;
                      return (
                        <button
                          key={src.id}
                          type="button"
                          onClick={() => {
                            if (source !== src.id) {
                              setSource(src.id);
                              setCouponError('');
                            }
                          }}
                          className={`px-2 py-1.5 rounded-xl border text-[11px] font-bold transition-all cursor-pointer text-center truncate ${
                            isSelected
                              ? 'bg-primary border-primary text-white shadow-xs'
                              : `bg-stone-50 border-stone-200 text-stone-700 hover:bg-white ${src.color}`
                          }`}
                        >
                          {src.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Ngày đặt hàng */}
                <div>
                  <label className="block text-[12px] font-bold text-stone-700 mb-1.5 flex items-center gap-1">
                    <span className="material-symbols-outlined text-[16px] text-stone-500">calendar_today</span>
                    Ngày đặt hàng
                  </label>
                  <input
                    type="date"
                    value={orderedAt}
                    onChange={e => setOrderedAt(e.target.value)}
                    className="w-full border border-stone-200 rounded-xl px-3.5 py-2 text-[13px] font-medium text-stone-800 bg-white focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                  />
                </div>
              </div>

              {isEdit && (order.pancake_order_id || (source !== 'website' && source !== 'pos')) && (
                <OrderCustomerDetails order={order} name={customerName} phone={customerPhone} address={customerAddress} />
              )}

              {/* Card 2: Thông tin khách hàng & Giao nhận (Website / POS / Khách lẻ) */}
              {canEditCustomer && (
                <div className="bg-white rounded-2xl p-4 sm:p-5 border border-stone-200/90 shadow-2xs space-y-3.5">
                  <div className="flex items-center justify-between pb-2 border-b border-stone-100">
                    <h3 className="text-[13px] font-bold uppercase tracking-wider text-stone-700 flex items-center gap-1.5">
                      <span className="material-symbols-outlined text-[18px] text-primary">person_pin</span>
                      Khách hàng & Nhận hàng
                    </h3>
                    {source === 'website' && (
                      <span className="text-[10.5px] font-bold px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-200">
                        Đơn Website
                      </span>
                    )}
                  </div>

                  <div className="space-y-3">
                    <div>
                      <label className="block text-[11.5px] font-bold text-stone-600 mb-1">Họ tên người nhận *</label>
                      <input
                        required
                        value={customerName}
                        onChange={e => setCustomerName(e.target.value)}
                        placeholder="VD: Nguyễn Văn A"
                        className="w-full border border-stone-200 rounded-xl px-3.5 py-2 text-[13px] text-stone-800 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                      />
                    </div>

                    <div>
                      <label className="block text-[11.5px] font-bold text-stone-600 mb-1">Số điện thoại *</label>
                      <input
                        required
                        value={customerPhone}
                        onChange={e => setCustomerPhone(e.target.value)}
                        placeholder="09..."
                        className="w-full border border-stone-200 rounded-xl px-3.5 py-2 text-[13px] text-stone-800 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                      />
                    </div>

                    <div>
                      <label className="block text-[11.5px] font-bold text-stone-600 mb-1">Địa chỉ nhận hàng *</label>
                      <input
                        required
                        value={customerAddress}
                        onChange={e => setCustomerAddress(e.target.value)}
                        placeholder="Số nhà, tên đường, phường/xã, quận/huyện..."
                        className="w-full border border-stone-200 rounded-xl px-3.5 py-2 text-[13px] text-stone-800 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                      />
                    </div>

                    {!source ? (
                      <div className="flex items-center gap-2.5 rounded-xl border border-dashed border-stone-300 bg-stone-50 px-3 py-2.5">
                        <span className="material-symbols-outlined text-[18px] text-stone-400">info</span>
                        <p className="text-[11.5px] text-stone-500">Chọn kênh bán hàng ở trên để chọn hình thức thanh toán.</p>
                      </div>
                    ) : !['shopee', 'tiktok'].includes(source) ? (
                    <div>
                      <label className="block text-[11.5px] font-bold text-stone-600 mb-1.5">Hình thức thanh toán *</label>
                      <div className="grid grid-cols-2 gap-2">
                        {[
                          { id: 'cash', label: source === 'pos' ? 'Tiền mặt (Tại quầy)' : 'COD (Tiền mặt)', icon: 'payments' },
                          { id: 'transfer', label: 'Chuyển khoản (CK)', icon: 'account_balance' },
                        ].map(pm => (
                          <div key={pm.id} className="group relative">
                            <button
                              type="button"
                              onClick={() => setPaymentMethod(pm.id)}
                              aria-describedby={`payment-tip-${pm.id}`}
                              className={`w-full p-2.5 rounded-xl border text-[11.5px] font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                                paymentMethod === pm.id
                                  ? 'bg-blue-50/80 border-blue-300 text-blue-900 shadow-2xs'
                                  : 'bg-stone-50 border-stone-200 text-stone-600 hover:bg-white'
                              }`}
                            >
                              <span className="material-symbols-outlined text-[16px]">{pm.icon}</span>
                              {pm.label}
                              <span className="material-symbols-outlined text-[14px] text-stone-400">info</span>
                            </button>
                            <div
                              id={`payment-tip-${pm.id}`}
                              role="tooltip"
                              className="pointer-events-none invisible absolute bottom-full left-1/2 z-30 mb-2 w-64 -translate-x-1/2 rounded-xl bg-stone-900 px-3 py-2.5 text-left opacity-0 shadow-xl transition-opacity duration-150 group-hover:visible group-hover:opacity-100 group-focus-within:visible group-focus-within:opacity-100"
                            >
                              <p className="flex items-center gap-1 text-[11px] font-extrabold text-amber-300">
                                <span className="material-symbols-outlined text-[14px]">account_balance_wallet</span>
                                Tiền về: {getPaymentDestination(source, pm.id).fund}
                              </p>
                              <p className="mt-1 text-[10.5px] font-medium leading-relaxed text-stone-100">{getPaymentDestination(source, pm.id).detail}</p>
                              <span className="absolute left-1/2 top-full -mt-1 size-2 -translate-x-1/2 rotate-45 bg-stone-900" />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                    ) : (
                      <div className="flex items-center gap-2.5 rounded-xl border border-stone-200 bg-stone-50 px-3 py-2.5">
                        <span className="material-symbols-outlined text-[18px] text-primary">account_balance_wallet</span>
                        <div>
                          <p className="text-[11.5px] font-bold text-stone-700">Thanh toán qua nền tảng</p>
                          <p className="text-[10.5px] text-stone-500">Doanh thu tự động vào quỹ {source === 'shopee' ? 'Shopee' : 'TikTok'}.</p>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Card 3: Vận chuyển & Trạng thái giao hàng */}
              <div className="bg-white rounded-2xl p-4 sm:p-5 border border-stone-200/90 shadow-2xs space-y-4">
                <div className="flex items-center justify-between pb-2 border-b border-stone-100">
                  <h3 className="text-[13px] font-bold uppercase tracking-wider text-stone-700 flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-[18px] text-primary">local_shipping</span>
                    Hình thức vận chuyển & Phí ship
                  </h3>
                </div>

                {/* Chọn Tiêu chuẩn vs Hỏa tốc */}
                <div>
                  <label className="block text-[12px] font-bold text-stone-700 mb-2">Hình thức vận chuyển *</label>
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setShippingMethod('standard')}
                      className={`p-3 rounded-2xl border text-left transition-all cursor-pointer flex items-center gap-2.5 ${
                        shippingMethod === 'standard'
                          ? 'bg-stone-100/80 border-stone-400 ring-2 ring-stone-300/60 shadow-xs'
                          : 'bg-stone-50/60 border-stone-200 hover:bg-white text-stone-600'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[22px] text-stone-600">local_shipping</span>
                      <div>
                        <p className="text-[12.5px] font-bold text-stone-900">Tiêu chuẩn</p>
                        <p className="text-[10.5px] text-stone-500">Toàn quốc (2-4 ngày)</p>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setShippingMethod('express')}
                      className={`p-3 rounded-2xl border text-left transition-all cursor-pointer flex items-center gap-2.5 relative overflow-hidden ${
                        shippingMethod === 'express'
                          ? 'bg-gradient-to-r from-orange-50 to-amber-50 border-orange-400 ring-2 ring-orange-400/40 shadow-xs'
                          : 'bg-stone-50/60 border-stone-200 hover:bg-white text-stone-600'
                      }`}
                    >
                      <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                        shippingMethod === 'express' ? 'bg-gradient-to-tr from-orange-500 to-amber-500 text-white' : 'bg-stone-200 text-stone-500'
                      }`}>
                        <span className="material-symbols-outlined text-[17px]">bolt</span>
                      </div>
                      <div>
                        <div className="flex items-center gap-1">
                          <p className="text-[12.5px] font-black text-orange-950">Hỏa tốc 4h</p>
                        </div>
                        <p className="text-[10.5px] text-orange-700/90 font-medium">Nội thành trong 4h</p>
                      </div>
                    </button>
                  </div>
                </div>

                {isEdit && (savedCarrierId || savedTrackingNumber) && (
                  <div className="flex items-center justify-between gap-3 rounded-xl border border-stone-200 bg-stone-50 px-3 py-2.5">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="h-8 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: savedCarrier.color }} />
                      <div className="min-w-0">
                        <p className="truncate text-[11px] font-extrabold text-stone-800">{savedCarrier.name}</p>
                        <p className="truncate font-mono text-[10px] text-stone-500">{savedTrackingNumber || 'Chưa nhập mã vận đơn'}</p>
                      </div>
                    </div>
                    <button type="button" onClick={() => setShowConfirmAcceptModal(true)} className="shrink-0 rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-[10px] font-bold text-stone-700 hover:bg-stone-100">
                      Chỉnh sửa
                    </button>
                  </div>
                )}

                {/* Phí ship thực tế (Shop chịu) */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-[12px] font-bold text-stone-700">Phí ship thực tế (Shop chịu)</label>
                    <button
                      type="button"
                      onClick={() => setLogisticsCost(0)}
                      className="text-[10px] font-bold px-2 py-0.5 rounded bg-stone-100 hover:bg-stone-200 text-stone-600 cursor-pointer transition-colors"
                      title="Đặt nhanh về 0đ (Freeship)"
                    >
                      Freeship (0đ)
                    </button>
                  </div>
                  <input
                    type="number"
                    min="0"
                    value={logisticsCost}
                    onChange={e => setLogisticsCost(Number(e.target.value))}
                    placeholder="0"
                    className="w-full border border-stone-200 rounded-xl px-3.5 py-2 text-[14px] font-mono font-bold text-stone-800 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                  />
                  <p className="text-[10.5px] text-stone-400 mt-1">
                    Phí shop nộp cho đơn vị vận chuyển — không cộng vào tiền khách trả, được trừ vào doanh thu trong Dashboard
                  </p>
                  {logisticsCost > 0 && (
                    <p className="text-[10.5px] text-emerald-700 font-semibold mt-1 flex items-center gap-1">
                      <span className="material-symbols-outlined text-[13px]">account_balance</span>
                      Tiền thực về tài khoản: {Math.round(
                        (isReplacement ? 0 : isSeeding ? totalPrice : Math.max(source === 'shopee' ? -Infinity : 0, (() => {
                          const base = totalPrice - appliedDiscount.amount;
                          if (source === 'website') return base + shippingFee;
                          return base;
                        })())) - logisticsCost
                      ).toLocaleString('vi-VN')}đ
                    </p>
                  )}
                </div>
              </div>

              {/* Card 4: Ghi chú */}
              <div className="bg-white rounded-2xl p-4 sm:p-5 border border-stone-200/90 shadow-2xs space-y-2">
                <label className="block text-[12px] font-bold text-stone-700">Ghi chú đơn hàng</label>
                <textarea
                  rows={2}
                  value={note}
                  onChange={e => setNote(e.target.value)}
                  placeholder="Ghi chú nội bộ hoặc yêu cầu của khách hàng..."
                  className="w-full border border-stone-200 rounded-xl p-3 text-[13px] text-stone-800 bg-stone-50/30 focus:bg-white focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary resize-none"
                />
              </div>

              {/* Đơn bị hoàn: Khối chỉnh phí hoàn */}
              {order?.status === 'returned' && (
                <div className="p-4 bg-amber-50 border border-amber-200 rounded-2xl space-y-2">
                  <label className="block text-[12px] font-bold text-amber-800">Phí hoàn trả thực tế (VNĐ)</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      value={returnCost}
                      onChange={e => setReturnCost(Number(e.target.value))}
                      className="flex-1 border border-amber-300 rounded-xl px-3 py-2 text-[14px] font-mono font-bold text-amber-900 bg-white focus:outline-none"
                    />
                    <button 
                      type="button"
                      onClick={handleSubmit} 
                      disabled={loading || (returnCost === (order.return_cost || 0) && note === (order.note || ''))}
                      className="px-4 py-2 bg-amber-600 text-white text-[12.5px] font-bold rounded-xl hover:bg-amber-700 transition-colors disabled:opacity-50 shadow-xs cursor-pointer"
                    >
                      Lưu phí
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* ═══════════ CỘT PHẢI (7/12): GIỎ HÀNG, SẢN PHẨM & TỔNG KẾT THANH TOÁN ═══════════ */}
            <div className="lg:col-span-7 space-y-4">
              {/* Card 1: Danh sách sản phẩm */}
              <div className="bg-white rounded-2xl p-5 border border-stone-200/90 shadow-2xs space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-stone-100">
                  <div className="flex items-center gap-2">
                    <span className="material-symbols-outlined text-[20px] text-primary">inventory_2</span>
                    <h3 className="text-[14px] font-bold text-stone-900">
                      Sản phẩm trong đơn ({displayedOrderItemCount})
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowProductPicker(true)}
                    className="px-3 py-1.5 rounded-xl bg-primary hover:bg-primary/90 text-white text-xs font-bold transition-all flex items-center gap-1 shadow-xs cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[16px]">add</span>
                    Thêm sản phẩm
                  </button>
                </div>

                {/* Items List */}
                {items.length === 0 ? (
                  <div className="border-2 border-dashed border-stone-200 rounded-2xl py-12 text-center text-stone-400 space-y-2">
                    <span className="material-symbols-outlined text-[42px] opacity-40">shopping_bag</span>
                    <p className="text-xs font-semibold text-stone-600">Chưa có sản phẩm nào trong đơn hàng</p>
                    <p className="text-[11px] text-stone-400">Bấm nút "Thêm sản phẩm" phía trên để chọn nến và phân loại</p>
                  </div>
                ) : (
                  <div className="divide-y divide-stone-100 max-h-[380px] overflow-y-auto pr-1">
                    {regularOrderItemEntries.map(({ item, index: idx }) => (
                      <div key={idx} className="py-3 flex items-center justify-between gap-3 first:pt-0 last:pb-0 group">
                        {/* Ảnh & Tên */}
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          {item.product_image ? (
                            <img 
                              src={item.product_image} 
                              alt={item.product_name} 
                              className="w-12 h-12 rounded-xl object-cover border border-stone-200 shrink-0 shadow-2xs" 
                            />
                          ) : (
                            <div className="w-12 h-12 rounded-xl bg-blue-50 border border-blue-200 text-primary flex items-center justify-center font-bold text-sm shrink-0">
                              {item.product_name?.charAt(0) || 'N'}
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="text-[13px] font-bold text-stone-900 truncate">{item.product_name}</p>
                            {item.sku_label && (
                              <span className="inline-block text-[10.5px] font-medium text-primary bg-blue-50 px-2 py-0.2 rounded-md border border-blue-200/60 mt-0.5 truncate max-w-full">
                                {item.sku_label}
                              </span>
                            )}
                            <p className="text-[11px] text-stone-400 mt-0.5">
                              Đơn giá: <strong className="text-stone-700 font-mono">{formatPrice(isReplacementMode ? (item.unit_cost || 0) : item.unit_price)}</strong>
                            </p>
                            <button
                              type="button"
                              onClick={() => setMaterialsIndex(idx)}
                              disabled={Boolean(statusSaving) || !isEdit || isReturned || isReturning || order?.status === 'cancelled' || ['failed', 'cancelled'].includes(order?.delivery_status)
                                || order?.items?.[idx]?.product_id !== item.product_id
                                || order?.items?.[idx]?.sku_id !== item.sku_id
                                || order?.items?.[idx]?.quantity !== item.quantity}
                              title={isReturned || order?.status === 'cancelled' ? 'Đơn đã hoàn hoặc huỷ không được đổi nguyên liệu' : 'Lưu đơn và số lượng sản phẩm trước khi đổi nguyên liệu'}
                              className="mt-1 inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-[11px] font-semibold text-primary no-underline transition-colors cursor-pointer enabled:hover:bg-blue-50 enabled:hover:text-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 disabled:text-stone-400 disabled:cursor-not-allowed"
                            >
                              <span aria-hidden="true" className="material-symbols-outlined shrink-0 text-[14px] leading-none">tune</span>
                              {item.material_overrides ? 'Nguyên liệu riêng · Chỉnh sửa' : 'Đổi nguyên liệu'}
                            </button>
                          </div>
                        </div>

                        {/* Bộ tăng giảm số lượng */}
                        <div className="flex items-center gap-1 shrink-0 bg-stone-50 p-1 rounded-xl border border-stone-200">
                          <button 
                            type="button"
                            onClick={() => handleQtyChange(idx, item.quantity - 1)} 
                            className="w-6 h-6 rounded-lg bg-white shadow-2xs border border-stone-200 flex items-center justify-center hover:bg-stone-100 text-stone-600 transition-colors cursor-pointer"
                          >
                            <span className="material-symbols-outlined text-[14px]">remove</span>
                          </button>
                          <input
                            type="number"
                            min="1"
                            value={item.quantity}
                            onChange={e => handleQtyChange(idx, e.target.value)}
                            className="w-9 text-center bg-transparent text-[13px] font-bold text-stone-800 focus:outline-none"
                          />
                          <button 
                            type="button"
                            onClick={() => handleQtyChange(idx, item.quantity + 1)} 
                            className="w-6 h-6 rounded-lg bg-white shadow-2xs border border-stone-200 flex items-center justify-center hover:bg-stone-100 text-stone-600 transition-colors cursor-pointer"
                          >
                            <span className="material-symbols-outlined text-[14px]">add</span>
                          </button>
                        </div>

                        {/* Thành tiền */}
                        <div className="text-right shrink-0 w-24">
                          <p className={`text-[13px] font-bold font-mono ${isReplacementMode ? 'text-red-600' : 'text-primary'}`}>
                            {formatPrice((isReplacementMode ? (item.unit_cost || 0) : item.unit_price) * item.quantity)}
                          </p>
                        </div>

                        {/* Nút Xoá */}
                        <button 
                          type="button"
                          onClick={() => handleRemoveItem(idx)} 
                          className="p-1.5 text-stone-300 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                          title="Xoá sản phẩm này"
                        >
                          <span className="material-symbols-outlined text-[18px]">delete</span>
                        </button>
                      </div>
                    ))}
                    {Object.entries(customOrderItemGroups).map(([group, entries]) => {
                      const totalQuantity = entries.reduce((sum, entry) => sum + (Number(entry.item.quantity) || 0), 0);
                      const totalAmount = entries.reduce((sum, entry) => sum + (isReplacementMode ? (entry.item.unit_cost || 0) : entry.item.unit_price) * entry.item.quantity, 0);
                      return <div key={group} className="flex items-center justify-between gap-3 py-4 first:pt-0 last:pb-0">
                        <div className="flex min-w-0 flex-1 items-center gap-3"><span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl border border-primary/20 bg-primary-container text-primary"><span className="material-symbols-outlined text-[22px]">folder_special</span></span><div className="min-w-0"><p className="truncate text-[13px] font-bold text-stone-900">{group}</p><p className="mt-0.5 text-[11px] text-stone-500">Đơn custom · {entries.length} mẫu · {totalQuantity} sản phẩm</p></div></div>
                        <div className="w-24 shrink-0 text-right"><p className={`font-mono text-[13px] font-bold ${isReplacementMode ? 'text-red-600' : 'text-primary'}`}>{formatPrice(totalAmount)}</p></div>
                        <button type="button" onClick={() => removeCustomOrderGroup(group)} className="rounded-lg p-1.5 text-stone-300 transition-colors hover:bg-red-50 hover:text-red-600" title="Xoá đơn custom khỏi đơn hàng"><span className="material-symbols-outlined text-[18px]">delete</span></button>
                      </div>;
                    })}
                  </div>
                )}
              </div>

              {/* Card 2: Mã giảm giá / Voucher */}
              {!isReplacementMode && !isSeedingMode && (
                <div className="bg-white rounded-2xl p-4 sm:p-5 border border-stone-200/90 shadow-2xs space-y-3">
                  <div className="flex items-center justify-between">
                    <label className="text-[12.5px] font-bold text-stone-800 flex items-center gap-1.5">
                      <span className="material-symbols-outlined text-[18px] text-amber-600">confirmation_number</span>
                      Ưu đãi & Khuyến mãi (Voucher)
                    </label>
                    {appliedDiscount.code && (
                      <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
                        Đã giảm {formatPrice(appliedDiscount.amount)}
                      </span>
                    )}
                  </div>

                  <div className="flex gap-2">
                    <select
                      value={discountCodeInput}
                      onChange={e => setDiscountCodeInput(e.target.value)}
                      className="flex-1 border border-stone-200 rounded-xl px-3.5 py-2 text-[13px] font-medium text-stone-800 bg-stone-50/40 focus:bg-white focus:outline-none focus:border-primary"
                    >
                      <option value="">-- Chọn mã giảm giá --</option>
                      {availableCoupons.map(c => (
                        <option key={c._id} value={c.code}>
                          {c.code} — {c.name} ({c.type === 'freeship' ? `${shippingDiscountLabel(c)} • ${shippingDiscountConditions(c)}` : c.type === 'percent' ? `Giảm ${c.value}%` : `Giảm ${formatPrice(c.value)}`})
                        </option>
                      ))}
                      {discountCodeInput && !availableCoupons.find(c => c.code === discountCodeInput) && (
                        <option value={discountCodeInput}>{discountCodeInput} (Đã dùng)</option>
                      )}
                    </select>
                    <button 
                      type="button" 
                      onClick={handleApplyCoupon} 
                      disabled={validatingCoupon || items.length === 0 || !discountCodeInput}
                      className="px-4 py-2 bg-stone-800 hover:bg-stone-900 text-white rounded-xl text-[12.5px] font-bold disabled:opacity-50 transition-colors shadow-2xs cursor-pointer"
                    >
                      {validatingCoupon ? 'Đang kiểm tra...' : 'Áp dụng'}
                    </button>
                  </div>
                  {couponError && <p className="text-red-600 text-[11.5px] font-medium">{couponError}</p>}
                </div>
              )}

              {/* Card 3: Bảng Tóm Tắt Thanh Toán (Financial Summary) */}
              {!isReplacementMode && !isSeedingMode ? (
                <div className="bg-gradient-to-br from-blue-50/40 via-white to-white rounded-2xl p-5 border border-blue-100 shadow-sm space-y-3">
                  <div className="flex items-center justify-between pb-2 border-b border-blue-100">
                    <h4 className="text-[13px] font-bold uppercase tracking-wider text-stone-800 flex items-center gap-1.5">
                      <span className="material-symbols-outlined text-[18px] text-primary">receipt</span>
                      Tổng kết thanh toán
                    </h4>
                    <label className="flex items-center gap-1.5 text-[11.5px] font-semibold text-stone-500 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={autoTotal}
                        onChange={e => setAutoTotal(e.target.checked)}
                        className="rounded text-primary focus:ring-primary w-3.5 h-3.5"
                      />
                      Tính tự động theo giỏ hàng
                    </label>
                  </div>

                  <div className="space-y-2 text-[13px]">
                    <div className="flex items-center justify-between gap-3 text-stone-600">
                      <label htmlFor="order-subtotal">Tạm tính tiền hàng:</label>
                      {autoTotal ? (
                        <span className="font-mono font-semibold text-stone-900">{formatPrice(totalPrice)}</span>
                      ) : (
                        <div className="flex items-center gap-2">
                          <input
                            id="order-subtotal"
                            type="number"
                            min={source === 'shopee' ? undefined : 0}
                            step="1"
                            required
                            value={totalPrice}
                            onChange={e => {
                              setTotalPrice(e.target.value === '' ? '' : Number(e.target.value));
                              setAppliedDiscount({ code: null, amount: 0 });
                            }}
                            className="w-36 sm:w-44 min-w-0 rounded-lg border border-blue-200 bg-white px-3 py-2 text-right font-mono font-semibold text-stone-900 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                          />
                          <span className="font-semibold">đ</span>
                        </div>
                      )}
                    </div>
                    {!autoTotal && (
                      <p className="text-[11px] text-stone-500">
                        Nhập tiền hàng trước phí vận chuyển và giảm giá. Áp dụng lại voucher sau khi đổi số tiền.
                      </p>
                    )}

                    {/* Phí vận chuyển khách trả — chỉ đơn website */}
                    {source === 'website' ? (
                      <div className="flex justify-between text-stone-600">
                        <span className="flex items-center gap-1">
                          <span>Phí vận chuyển (Khách trả):</span>
                          {shippingMethod === 'express' && (
                            <span className="text-[10px] font-black text-orange-600 bg-orange-100 px-1.5 py-0.2 rounded flex items-center gap-0.5">
                              <span className="material-symbols-outlined text-[11px]">bolt</span>
                              Hỏa tốc
                            </span>
                          )}
                        </span>
                        <span className="font-mono font-semibold text-stone-900">+{formatPrice(shippingFee)}</span>
                      </div>
                    ) : logisticsCost > 0 && (
                      <div className="flex justify-between text-rose-700">
                        <span className="flex items-center gap-1">
                          <span>Phí vận chuyển (shop chịu):</span>
                          {shippingMethod === 'express' && (
                            <span className="text-[10px] font-black text-orange-600 bg-orange-100 px-1.5 py-0.2 rounded flex items-center gap-0.5">
                              <span className="material-symbols-outlined text-[11px]">bolt</span>
                              Hỏa tốc
                            </span>
                          )}
                        </span>
                        <span className="font-mono font-semibold">-{formatPrice(logisticsCost)}</span>
                      </div>
                    )}

                    {appliedDiscount.amount > 0 && (
                      <div className="flex justify-between text-emerald-700 font-semibold">
                        <span>Chiết khấu Voucher ({appliedDiscount.code}):</span>
                        <span className="font-mono">-{formatPrice(appliedDiscount.amount)}</span>
                      </div>
                    )}

                    <div className="pt-3 border-t border-blue-100 flex items-baseline justify-between">
                      <div>
                        <span className="text-sm font-bold text-stone-900 block">TỔNG KHÁCH PHẢI TRẢ:</span>
                        <span className="text-[11px] text-stone-500 font-normal">Không bao gồm phí ship do shop chi trả</span>
                      </div>
                      <span className="text-xl sm:text-2xl font-black font-mono text-primary">
                        {formatPrice(customerPayable)}
                      </span>
                    </div>

                    {customGroup && (
                      <div className="space-y-2 border-t border-dashed border-blue-100 pt-2.5">
                        <div className="flex items-center justify-between gap-3 text-[12px] font-semibold text-rose-700">
                          <span>Chi phí khác:</span>
                          <span className="font-mono">-{formatPrice(customOtherCost)}</span>
                        </div>
                        <div className="flex items-center justify-between gap-3 rounded-xl bg-primary-container/45 px-3 py-2.5">
                          <div><p className="text-[11px] font-black uppercase tracking-wide text-on-surface">Thực tế nhận được</p><p className="text-[9px] text-on-surface-variant">Số tiền cộng vào tài sản</p></div>
                          <span className="font-mono text-lg font-black text-primary">{formatPrice(actualCustomRevenue)}</span>
                        </div>
                      </div>
                    )}

                    {/* Doanh thu thực sau khi trừ phí ship shop chịu */}
                    {logisticsCost > 0 && (
                      <div className="flex justify-between text-[11.5px] text-stone-500 pt-1 border-t border-dashed border-stone-200">
                        <span className="flex items-center gap-1">
                          <span className="material-symbols-outlined text-[13px] text-stone-400">account_balance</span>
                          Doanh thu thực (sau trừ phí ship shop chịu):
                        </span>
                        <span className="font-mono font-semibold text-stone-700">
                          {formatPrice(Math.max(source === 'shopee' ? -Infinity : 0, (() => {
                            const base = totalPrice - appliedDiscount.amount;
                            const gross = source === 'website' ? base + shippingFee : base;
                            return gross - logisticsCost;
                          })()))}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              ) : isReplacementMode ? (
                <div className="bg-red-50 rounded-2xl p-5 border border-red-200 flex items-start gap-3 text-red-800">
                  <span className="material-symbols-outlined text-[24px] text-red-600">info</span>
                  <div>
                    <p className="text-[13.5px] font-bold">Đơn Hàng Giao Bù</p>
                    <p className="text-[12px] opacity-90 mt-0.5 leading-relaxed">
                      Doanh thu ghi nhận 0đ (không thu tiền khách). Hệ thống sẽ xuất kho và tính chi phí giá vốn để quản lý lợi nhuận chính xác.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="bg-purple-50 rounded-2xl p-5 border border-purple-200 flex items-start gap-3 text-purple-900">
                  <span className="material-symbols-outlined text-[24px] text-purple-600">campaign</span>
                  <div>
                    <p className="text-[13.5px] font-bold">Đơn Hàng Seeding</p>
                    <p className="text-[12px] opacity-90 mt-0.5 leading-relaxed">
                      Đơn ghi nhận quảng bá / review sản phẩm. Chi phí sẽ được khấu trừ vào Quỹ Marketing / Tài sản chung.
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>
          </fieldset>
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-4 bg-slate-50/90 border-t border-stone-200/80 flex justify-between items-center flex-shrink-0">
          <div className="flex items-center gap-2">
            {isEdit && (
              <>
                {order.status !== 'returned' && !isCancelledOrder && !['returned', 'failed', 'cancelled'].includes(order.delivery_status) && !isReplacementMode && !isSeedingMode && (
                  <button
                    type="button"
                    onClick={onMarkReturn}
                    disabled={Boolean(statusSaving)}
                    className="px-3.5 py-2 text-amber-700 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer shadow-2xs"
                  >
                    <span className="material-symbols-outlined text-[17px]">assignment_return</span>
                    {isReturning ? 'Xác nhận đã hoàn về' : 'Đánh dấu hoàn hàng'}
                  </button>
                )}
                {order.source === 'shopee'
                  && !isCancelledOrder
                  && !order.is_seeding
                  && order.payment_status !== 'paid'
                  && order.marketplace_reconciliation?.settlement_state !== 'settled'
                  && !['returned', 'failed', 'cancelled'].includes(order.delivery_status) && (
                  <button
                    type="button"
                    onClick={onMarkSeeding}
                    disabled={Boolean(statusSaving)}
                    className="px-3.5 py-2 text-purple-700 bg-purple-50 hover:bg-purple-100 border border-purple-200 rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer shadow-2xs"
                  >
                    <span className="material-symbols-outlined text-[17px]">campaign</span>
                    Đánh dấu seeding
                  </button>
                )}
                
                <button
                  type="button"
                  onClick={onDelete}
                  disabled={Boolean(statusSaving)}
                  className="px-3.5 py-2 text-red-600 hover:bg-red-50 border border-transparent hover:border-red-200 rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[17px]">delete</span>
                  Xóa đơn
                </button>
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button type="button" onClick={onClose} disabled={Boolean(statusSaving)} className="px-4 py-2 text-on-surface-variant text-[14px] font-medium hover:bg-surface-container rounded-lg transition-colors">
              {isCancelledOrder ? 'Đóng' : 'Hủy'}
            </button>
            {!isEdit && <button type="button" onClick={e => handleSubmit(e, true)} disabled={loading || (!isSeeding && items.length === 0)} className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-primary px-4 py-2.5 text-sm font-semibold text-primary hover:bg-blue-50 disabled:opacity-40"><span aria-hidden="true" className="material-symbols-outlined text-lg">add_link</span>Tạo đơn & link theo dõi</button>}
            {(!isEdit || (order.status !== 'returned' && !isCancelledOrder)) && (
              <button onClick={e => handleSubmit(e, false)} disabled={loading || linkLoading || Boolean(statusSaving) || (!isSeeding && items.length === 0)}
                className="px-6 py-2.5 bg-primary text-white text-[14px] font-semibold rounded-lg hover:opacity-90 transition-opacity disabled:opacity-60 flex items-center gap-2 shadow-sm">
                {loading && <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />}
                {isEdit ? 'Lưu thay đổi' : 'Tạo đơn hàng'}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Product Picker Sub-modal */}
      {showProductPicker && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/30 backdrop-blur-sm" onClick={() => setShowProductPicker(false)} />
          <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[75vh] flex flex-col animate-[fadeIn_0.15s_ease]">
            <div className="px-5 py-4 border-b border-outline-variant/30 flex flex-col gap-3">
              <div className="flex justify-between items-center">
                <h3 className="font-bold text-[16px] text-on-surface">Chọn sản phẩm</h3>
                <button onClick={() => setShowProductPicker(false)} className="p-1.5 rounded-lg hover:bg-surface-container transition-colors">
                  <span className="material-symbols-outlined text-[20px] text-on-surface-variant">close</span>
                </button>
              </div>
              <div className="grid gap-2 sm:grid-cols-[190px_1fr]">
                <select value={productGroupFilter} onChange={event => { const value = event.target.value; setProductGroupFilter(value); if (value !== 'all' && value !== 'sellable') setCustomGroup(value); }} className="h-10 rounded-lg border border-outline-variant/50 bg-surface-container-low px-3 text-[12px] font-bold text-on-surface outline-none focus:border-primary focus:bg-white">
                  <option value="all">Tất cả sản phẩm</option>
                  <option value="sellable">Sản phẩm thường</option>
                  {customProductGroups.map(group => <option key={group} value={group}>Đơn custom · {group}</option>)}
                </select>
                <div className="relative">
                  <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-[18px] text-on-surface-variant">search</span>
                  <input type="text" placeholder="Tìm tên hoặc mã sản phẩm..." value={productSearch} onChange={(e) => setProductSearch(e.target.value)} className="h-10 w-full rounded-lg border border-outline-variant/50 bg-surface-container-low pl-9 pr-3 text-[13px] text-on-surface outline-none transition-all focus:border-primary focus:bg-white" autoFocus />
                </div>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {filteredProducts.length === 0 && filteredCustomGroups.length === 0 && (
                <p className="text-center text-on-surface-variant py-8">Chưa có sản phẩm nào phù hợp.</p>
              )}
              {filteredProducts.map(product => (
                <div key={product._id} className="border border-outline-variant/30 rounded-xl overflow-hidden">
                  {/* Sản phẩm không có phân loại → chọn thẳng */}
                  <div
                    onClick={() => (!product.skus || product.skus.length === 0) && handlePickProduct(product)}
                    className={`flex items-center gap-3 px-4 py-3 ${!product.skus || product.skus.length === 0 ? 'hover:bg-primary-container/20 cursor-pointer' : 'bg-surface-container-lowest'}`}
                  >
                    {product.image ? (
                      <img src={getImageUrl(product.image)} alt={product.name} className="w-9 h-9 rounded-lg object-cover" />
                    ) : (
                      <div className="w-9 h-9 rounded-lg bg-primary-container flex items-center justify-center text-primary font-bold text-sm">
                        {product.name.charAt(0)}
                      </div>
                    )}
                    <div className="flex-1">
                      <p className="font-bold text-[14px] text-on-surface">{product.name}</p>
                      <p className="text-[11px] text-on-surface-variant">{product.productId}{product.product_type === 'custom' ? ` · ${product.custom_group}` : ''}</p>
                    </div>
                    {(!product.skus || product.skus.length === 0) && (
                      <span className="text-[13px] font-bold text-primary">{formatPrice(product.base_price)}</span>
                    )}
                  </div>
                  {/* Các phân loại */}
                  {product.skus?.map(sku => {
                    const skuLabel = sku.combination?.map(optId => {
                      for (const g of product.variant_groups || []) {
                        const opt = g.options.find(o => o.id === optId);
                        if (opt) return opt.label;
                      }
                      return optId;
                    }).join(' - ') || 'Mặc định';
                    return (
                      <div
                        key={sku.id}
                        onClick={() => handlePickProduct(product, sku)}
                        className="flex items-center gap-3 px-4 py-2.5 border-t border-dashed border-outline-variant/30 hover:bg-primary-container/20 cursor-pointer pl-10"
                      >
                        <span className="material-symbols-outlined text-[14px] text-outline-variant">subdirectory_arrow_right</span>
                        <span className="text-[13px] text-on-surface-variant flex-1">Phân loại: <span className="text-on-surface font-semibold">{skuLabel}</span></span>
                        <span className="text-[13px] font-bold text-primary">{formatPrice(sku.price || product.base_price)}</span>
                      </div>
                    );
                  })}
                </div>
              ))}
              {filteredCustomGroups.length > 0 && <div className="pt-2"><div className="mb-2 flex items-center gap-2 px-1"><span className="h-px flex-1 bg-outline-variant/40" /><span className="text-[9px] font-bold uppercase tracking-[.14em] text-on-surface-variant">Đơn custom</span><span className="h-px flex-1 bg-outline-variant/40" /></div><div className="space-y-2">{filteredCustomGroups.map(({ group, products: groupProducts }) => {
                const totalQuantity = groupProducts.reduce((sum, product) => sum + Math.max(1, Number(product.custom_quantity) || 1), 0);
                const totalAmount = groupProducts.reduce((sum, product) => sum + (Number(product.base_price) || 0) * Math.max(1, Number(product.custom_quantity) || 1), 0);
                const locked = groupProducts.some(product => product.custom_group_locked);
                return <button type="button" key={group} disabled={locked} onClick={() => handlePickCustomGroup(group, groupProducts)} className="flex w-full items-center gap-3 rounded-xl border border-primary/20 bg-primary-container/15 px-4 py-3.5 text-left transition-colors hover:border-primary/40 hover:bg-primary-container/35 disabled:cursor-not-allowed disabled:border-outline-variant disabled:bg-surface-container-low disabled:opacity-65"><span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${locked ? 'bg-outline-variant text-on-surface-variant' : 'bg-primary text-white'}`}><span className="material-symbols-outlined text-[20px]">{locked ? 'lock' : 'folder_special'}</span></span><span className="min-w-0 flex-1"><span className="block truncate text-[14px] font-bold text-on-surface">{group}</span><span className="mt-0.5 block text-[11px] text-on-surface-variant">{locked ? 'Đã được dùng · Không thể thêm lại' : `Đơn custom · ${groupProducts.length} mẫu · ${totalQuantity} sản phẩm`}</span></span><span className="shrink-0 text-right"><span className="block text-[12px] font-bold text-primary">{formatPrice(totalAmount)}</span><span className="mt-0.5 block text-[9px] font-semibold text-on-surface-variant">{locked ? 'Đã khóa' : 'Thêm vào đơn'}</span></span><span className="material-symbols-outlined shrink-0 text-[18px] text-primary">{locked ? 'lock' : 'add'}</span></button>;
              })}</div></div>}
            </div>
          </div>
        </div>
      )}

      {materialsIndex !== null && items[materialsIndex] && (
        <OrderItemMaterialsModal
          orderId={order._id}
          index={materialsIndex}
          item={items[materialsIndex]}
          onClose={() => setMaterialsIndex(null)}
          onSaved={({ item, order: updatedOrder }) => {
            setItems(current => current.map((currentItem, index) => index === materialsIndex
              ? { ...currentItem, material_overrides: item.material_overrides, materials_key: item.materials_key, unit_cost: item.unit_cost }
              : currentItem));
            setMaterialsIndex(null);
            onMaterialsSaved?.(updatedOrder);
          }}
        />
      )}

      {/* Deposit Fund Sub-modal */}
      {showDepositModal && (
        <DepositModal 
          requiredAmount={requiredDepositAmount} 
          onClose={() => setShowDepositModal(false)} 
          onSuccess={handleDepositSuccess} 
        />
      )}

      {/* Accept Order & Set Tracking Code / Shipping Fee Sub-modal */}
      {showConfirmAcceptModal && (
        <AcceptOrderModal
          order={order}
          currentOrderId={orderId || order?.orderId || ''}
          currentLogisticsCost={logisticsCost}
          customerName={customerName}
          customerPhone={customerPhone}
          customerAddress={customerAddress}
          shippingMethod={shippingMethod}
          paymentMethod={paymentMethod}
          finalPrice={isReplacement ? 0 : isSeeding ? totalPrice : Math.max(source === 'shopee' ? -Infinity : 0, (() => {
            const base = totalPrice - appliedDiscount.amount;
            if (source === 'website') return base + shippingFee;
            return base;
          })())}
          note={note}
          onClose={() => setShowConfirmAcceptModal(false)}
          onConfirm={handleConfirmAcceptOrder}
          loading={confirmAcceptLoading}
        />
      )}
    </div>
  );
}

// ── Modal Chấp nhận đơn & Nhập mã vận đơn / Phí ship (Đơn Website) ──
function AcceptOrderModal({
  order,
  currentOrderId,
  currentLogisticsCost,
  customerName,
  customerPhone,
  customerAddress,
  shippingMethod,
  paymentMethod,
  finalPrice,
  note,
  onClose,
  onConfirm,
  loading = false
}) {
  const [shippingCarrier, setShippingCarrier] = useState(() => inferLegacyCarrier(order) || 'spx');
  const [trackingNumber, setTrackingNumber] = useState(() => getTrackingNumber(order));
  const [trackingUrl, setTrackingUrl] = useState(order?.tracking_url || '');
  const [newLogisticsCost, setNewLogisticsCost] = useState(currentLogisticsCost ?? 0);
  const [copiedField, setCopiedField] = useState(null);
  const [modalError, setModalError] = useState('');

  const codAmount = paymentMethod === 'cash' ? finalPrice : 0;
  const quickCostPresets = [0, 16500, 22000, 30000, 35000, 45000];
  const selectedCarrier = getShippingCarrier(shippingCarrier);

  const handleCopy = (text, field) => {
    if (!text) return;
    navigator.clipboard.writeText(text);
    setCopiedField(field);
    setTimeout(() => setCopiedField(null), 1800);
  };

  const handleCopyAllForCarrier = () => {
    const textToCopy = `[ĐƠN HÀNG CANDLET - ${selectedCarrier.name.toUpperCase()}]
• Người nhận: ${customerName || 'Khách hàng'}
• Số điện thoại: ${customerPhone || 'Chưa có SĐT'}
• Địa chỉ giao hàng: ${customerAddress || 'Chưa cập nhật'}
• Mã tham chiếu Website: ${order?.orderId || currentOrderId}
• Tiền thu hộ COD: ${codAmount > 0 ? formatPrice(codAmount) : '0 VNĐ (Đã chuyển khoản - KHÔNG THU TIỀN)'}
• Gói vận chuyển: ${shippingMethod === 'express' ? 'Hỏa tốc 4h' : 'Tiêu chuẩn'}
• Tên hàng hóa: Nến thơm handmade Candlet (Hàng dễ vỡ)
• Chỉ dẫn giao hàng: Cho xem hàng, không cho thử${note ? `\n• Ghi chú của khách: ${note}` : ''}`;

    navigator.clipboard.writeText(textToCopy);
    setCopiedField('all');
    setTimeout(() => setCopiedField(null), 2500);
  };

  const handleSave = (e) => {
    e.preventDefault();
    if (!trackingNumber.trim()) {
      setModalError(`Vui lòng nhập mã vận đơn của ${selectedCarrier.name}`);
      return;
    }
    setModalError('');
    onConfirm({
      shippingCarrier,
      trackingNumber: trackingNumber.trim(),
      trackingUrl: trackingUrl.trim(),
      newLogisticsCost: Math.max(0, Number(newLogisticsCost) || 0),
      saveDirectly: true
    });
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-2.5 sm:p-5 animate-[fadeIn_0.15s_ease]">
      <div className="absolute inset-0 bg-black/55 backdrop-blur-[3px]" onClick={onClose} />
      <div className="relative flex max-h-[94vh] w-full max-w-[760px] flex-col overflow-hidden rounded-[28px] border border-outline-variant/60 bg-surface-container-lowest shadow-[0_28px_90px_rgba(0,0,0,0.28)]">
        
        {/* Header đơn vị vận chuyển & Chấp nhận đơn */}
        <div className="flex shrink-0 items-center justify-between bg-primary px-5 py-4 text-white sm:px-7 sm:py-5">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-white/20 bg-white/10 shadow-inner">
              <span className="material-symbols-outlined text-[22px] text-white">local_shipping</span>
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-[16px] font-extrabold leading-snug text-white sm:text-[18px]">
                  Thiết lập đơn vị vận chuyển
                </h3>
                <span className="rounded-full border border-white/20 bg-white/15 px-2.5 py-1 text-[9px] font-extrabold uppercase tracking-wider text-white">
                  {selectedCarrier.shortName}
                </span>
              </div>
              <p className="mt-0.5 text-[11px] font-normal text-white/70 sm:text-xs">
                Chọn hãng giao hàng, nhập mã vận đơn và chi phí thực tế
              </p>
            </div>
          </div>
          <button 
            type="button" 
            onClick={onClose} 
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-white/10 bg-white/5 text-white/70 transition-colors hover:bg-white/15 hover:text-white"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        {/* Modal Body */}
        <form onSubmit={handleSave} className="flex-1 space-y-5 overflow-y-auto bg-surface-container-low p-4 text-on-surface sm:p-6">
          
          <section className="rounded-2xl border border-outline-variant/55 bg-surface-container-lowest p-4 shadow-xs sm:p-5">
            <div className="mb-3 flex items-end justify-between gap-3">
              <div>
                <label className="block text-[13px] font-extrabold text-on-surface">Chọn đơn vị vận chuyển</label>
                <p className="mt-0.5 text-[10.5px] text-on-surface-variant">Chọn hãng bạn đã tạo vận đơn cho khách</p>
              </div>
              <span className="rounded-full bg-primary-container px-2.5 py-1 text-[9px] font-extrabold uppercase tracking-wide text-primary">10 lựa chọn</span>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
              {SHIPPING_CARRIERS.map((carrier) => (
                <button
                  key={carrier.id}
                  type="button"
                  onClick={() => { setShippingCarrier(carrier.id); setTrackingUrl(''); }}
                  className={`relative flex min-h-[92px] flex-col items-center justify-center overflow-hidden rounded-xl border px-2.5 py-2.5 text-center transition-all ${shippingCarrier === carrier.id ? 'border-primary bg-primary-container text-primary ring-2 ring-primary/15 shadow-xs' : 'border-outline-variant/55 bg-surface-container-lowest text-on-surface-variant hover:-translate-y-0.5 hover:border-primary/45 hover:shadow-sm'}`}
                >
                  <span className="mb-1.5 flex size-9 items-center justify-center overflow-hidden rounded-xl border border-black/5 bg-white shadow-xs">
                    {carrier.logo ? (
                      <img src={carrier.logo} alt={`Logo ${carrier.name}`} className="h-full w-full object-contain" loading="lazy" />
                    ) : (
                      <span className="material-symbols-outlined text-[20px]" style={{ color: carrier.color }}>local_shipping</span>
                    )}
                  </span>
                  <span className="block w-full truncate text-[10.5px] font-extrabold">{carrier.shortName}</span>
                  <span className="block w-full truncate text-[8px] opacity-60">{carrier.name}</span>
                  {shippingCarrier === carrier.id && <span className="material-symbols-outlined absolute right-2 top-2 text-[15px]">check_circle</span>}
                </button>
              ))}
            </div>
          </section>

          {/* Nút 1-Click sao chép thông tin cho hãng đã chọn */}
          <button
            type="button"
            onClick={handleCopyAllForCarrier}
            className={`flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border px-4 py-3 text-[12.5px] font-bold transition-all ${
              copiedField === 'all'
                ? 'border-primary bg-primary text-white shadow-sm'
                : 'border-primary/25 bg-primary-container/65 text-primary hover:border-primary/40 hover:bg-primary-container'
            }`}
          >
            <span className="material-symbols-outlined text-[17px]">
              {copiedField === 'all' ? 'task_alt' : 'content_copy'}
            </span>
            <span>
              {copiedField === 'all' 
                ? `✓ Đã sao chép thông tin cho ${selectedCarrier.shortName}!`
                : `Sao chép thông tin để tạo đơn trên ${selectedCarrier.shortName}`
              }
            </span>
          </button>

          {/* Quick Copy Panel theo từng ô thông tin */}
          <div className="space-y-2.5 rounded-2xl border border-outline-variant/55 bg-surface-container-lowest p-4 shadow-xs sm:p-5">
            <div className="flex items-center justify-between pb-2 border-b border-stone-200">
              <span className="text-[11px] font-bold uppercase tracking-wider text-stone-600 flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[15px]">pin_drop</span>
                Thông tin nhận hàng của khách
              </span>
              <span className="text-[10px] text-stone-500 font-medium">Bấm nút để copy từng ô</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[12px]">
              {/* Người nhận */}
              <div className="flex items-center justify-between bg-white px-3 py-2 rounded-xl border border-stone-200">
                <div className="truncate pr-2">
                  <span className="text-[9.5px] text-stone-400 block font-semibold uppercase">Người nhận</span>
                  <span className="font-bold text-stone-900 truncate block">{customerName || 'Chưa có tên'}</span>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopy(customerName, 'name')}
                  className="px-2 py-1 rounded-lg bg-stone-100 hover:bg-stone-200 text-stone-700 text-[11px] font-bold flex items-center gap-1 shrink-0 transition-colors cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[13px]">
                    {copiedField === 'name' ? 'check' : 'content_copy'}
                  </span>
                  {copiedField === 'name' ? 'Đã chép' : 'Copy'}
                </button>
              </div>

              {/* SĐT */}
              <div className="flex items-center justify-between bg-white px-3 py-2 rounded-xl border border-stone-200">
                <div className="truncate pr-2">
                  <span className="text-[9.5px] text-stone-400 block font-semibold uppercase">Số điện thoại</span>
                  <span className="font-bold font-mono text-stone-900 truncate block">{customerPhone || 'Chưa có SĐT'}</span>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopy(customerPhone, 'phone')}
                  className="px-2 py-1 rounded-lg bg-stone-100 hover:bg-stone-200 text-stone-700 text-[11px] font-bold flex items-center gap-1 shrink-0 transition-colors cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[13px]">
                    {copiedField === 'phone' ? 'check' : 'content_copy'}
                  </span>
                  {copiedField === 'phone' ? 'Đã chép' : 'Copy'}
                </button>
              </div>
            </div>

            {/* Địa chỉ giao hàng */}
            <div className="flex items-start justify-between bg-white px-3 py-2.5 rounded-xl border border-stone-200 gap-2">
              <div className="flex-1">
                <span className="text-[9.5px] text-stone-400 block font-semibold uppercase">Địa chỉ nhận hàng</span>
                <p className="font-semibold text-stone-900 text-[12px] leading-snug">
                  {customerAddress || 'Chưa cập nhật địa chỉ'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleCopy(customerAddress, 'address')}
                className="px-2.5 py-1.5 rounded-lg bg-stone-100 hover:bg-stone-200 text-stone-700 text-[11px] font-bold flex items-center gap-1 shrink-0 transition-colors cursor-pointer"
              >
                <span className="material-symbols-outlined text-[13px]">
                  {copiedField === 'address' ? 'check' : 'content_copy'}
                </span>
                {copiedField === 'address' ? 'Đã chép' : 'Copy'}
              </button>
            </div>

            {/* Tiền thu hộ COD & Mã tham chiếu */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[12px]">
              <div className="flex items-center justify-between bg-white px-3 py-2 rounded-xl border border-stone-200">
                <div>
                  <span className="text-[9.5px] text-stone-400 block font-semibold uppercase">Tiền thu hộ COD</span>
                  <span className="font-mono font-bold text-stone-900">
                    {paymentMethod === 'cash' ? formatPrice(codAmount) : '0 VNĐ (Đã CK)'}
                  </span>
                </div>
                {paymentMethod === 'cash' && (
                  <button
                    type="button"
                    onClick={() => handleCopy(String(Math.round(codAmount)), 'cod')}
                    className="px-2 py-1 rounded-lg bg-stone-100 hover:bg-stone-200 text-stone-700 text-[11px] font-bold flex items-center gap-1 shrink-0 transition-colors cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[13px]">
                      {copiedField === 'cod' ? 'check' : 'content_copy'}
                    </span>
                    {copiedField === 'cod' ? 'Đã chép' : 'Copy COD'}
                  </button>
                )}
              </div>

              <div className="flex items-center justify-between bg-white px-3 py-2 rounded-xl border border-stone-200">
                <div>
                  <span className="text-[9.5px] text-stone-400 block font-semibold uppercase">Mã tham chiếu Web</span>
                  <span className="font-mono font-bold text-stone-900">
                    #{order?.orderId || currentOrderId}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopy(order?.orderId || currentOrderId, 'ref')}
                  className="px-2 py-1 rounded-lg bg-stone-100 hover:bg-stone-200 text-stone-700 text-[11px] font-bold flex items-center gap-1 shrink-0 transition-colors cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[13px]">
                    {copiedField === 'ref' ? 'check' : 'content_copy'}
                  </span>
                  {copiedField === 'ref' ? 'Đã chép' : 'Copy mã'}
                </button>
              </div>
            </div>
          </div>

          {/* Form inputs */}
          <section className="space-y-5 rounded-2xl border border-outline-variant/55 bg-surface-container-lowest p-4 shadow-xs sm:p-5">
            
            {/* Mã vận đơn */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-[12.5px] font-bold text-stone-900 flex items-center gap-1">
                  <span>Mã vận đơn {selectedCarrier.name}</span>
                  <span className="text-stone-500 font-normal text-xs">(bắt buộc)</span>
                </label>
              </div>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-stone-500 font-bold text-xs font-mono">
                  {selectedCarrier.shortName}
                </div>
                <input
                  type="text"
                  required
                  value={trackingNumber}
                  onChange={e => setTrackingNumber(e.target.value)}
                  placeholder={`Nhập mã vận đơn ${selectedCarrier.shortName}`}
                  className="w-full rounded-xl border border-outline-variant bg-surface-container-lowest py-3 pl-24 pr-4 font-mono text-[14px] font-bold text-on-surface outline-none transition focus:border-primary focus:ring-4 focus:ring-primary/10"
                />
              </div>
              <p className="text-[11px] text-stone-500 mt-1">
                Nhập mã do {selectedCarrier.name} cấp sau khi tạo đơn. Mã đơn website #{order?.orderId || currentOrderId} vẫn được giữ nguyên.
              </p>
            </div>

            <div>
              <label className="mb-1.5 block text-[12.5px] font-bold text-stone-900">
                Liên kết tra cứu <span className="font-normal text-stone-500">(không bắt buộc)</span>
              </label>
              <input
                type="url"
                value={trackingUrl}
                onChange={e => setTrackingUrl(e.target.value)}
                placeholder="https://..."
                className="w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3.5 py-3 text-[13px] text-on-surface outline-none transition focus:border-primary focus:ring-4 focus:ring-primary/10"
              />
              <p className="mt-1 text-[11px] text-stone-500">
                Hệ thống tự tạo liên kết cho các hãng được hỗ trợ. Với Ahamove, GrabExpress hoặc hãng khác, bạn có thể dán liên kết theo dõi do hãng cung cấp.
              </p>
            </div>

            {/* Phí ship thực tế hãng vận chuyển báo (Shop chịu) */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-[12.5px] font-bold text-stone-900 flex items-center gap-1">
                  <span>Phí ship thực tế do {selectedCarrier.shortName} báo (VNĐ)</span>
                  <span className="text-stone-500 font-normal text-xs">(trừ vào chi phí shop)</span>
                </label>
                <span className="text-[12px] font-mono font-bold text-stone-900">
                  {formatPrice(newLogisticsCost)}
                </span>
              </div>
              <div className="relative mb-2">
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={newLogisticsCost}
                  onChange={e => setNewLogisticsCost(Number(e.target.value))}
                  placeholder="0"
                  className="w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3.5 py-3 pr-12 font-mono text-[14px] font-bold text-on-surface outline-none transition focus:border-primary focus:ring-4 focus:ring-primary/10"
                />
                <div className="absolute inset-y-0 right-0 pr-3.5 flex items-center pointer-events-none text-stone-500 font-bold text-xs">
                  VNĐ
                </div>
              </div>

              {/* Preset cước nhanh */}
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[11px] text-stone-500 font-medium mr-1">Chọn nhanh:</span>
                {quickCostPresets.map(preset => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setNewLogisticsCost(preset)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-mono font-bold border transition-colors cursor-pointer ${
                      newLogisticsCost === preset
                        ? 'border-primary bg-primary text-white shadow-2xs'
                        : 'border-outline-variant/70 bg-surface-container-low text-on-surface-variant hover:border-primary/35 hover:bg-primary-container/45'
                    }`}
                  >
                    {preset === 0 ? '0đ (Freeship)' : `${(preset / 1000).toLocaleString('vi-VN')}k`}
                  </button>
                ))}
              </div>
              <p className="text-[11px] text-stone-500 mt-1.5">
                Khoản cước trả cho {selectedCarrier.name} sẽ được ghi nhận vào chi phí giao vận trong báo cáo tài chính của shop.
              </p>
            </div>
          </section>

          {/* Error Message */}
          {modalError && (
            <div className="p-3 bg-stone-100 border border-stone-400 rounded-xl text-stone-900 text-xs font-semibold flex items-center gap-2">
              <span className="material-symbols-outlined text-[16px]">error</span>
              <span>{modalError}</span>
            </div>
          )}

          {/* Action buttons */}
          <div className="sticky -bottom-4 z-10 -mx-4 -mb-4 flex items-center justify-end gap-2 border-t border-outline-variant/60 bg-surface-container-lowest/95 px-4 py-3 shadow-[0_-10px_30px_rgba(0,0,0,0.05)] backdrop-blur sm:-bottom-6 sm:-mx-6 sm:-mb-6 sm:px-6 sm:py-4">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="cursor-pointer rounded-xl border border-outline-variant bg-surface-container-lowest px-4 py-2.5 text-[13px] font-bold text-on-surface-variant transition-colors hover:bg-surface-container"
            >
              Hủy bỏ
            </button>
            <button
              type="submit"
              disabled={loading}
              className="flex cursor-pointer items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-[13px] font-bold text-white shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md disabled:opacity-50 disabled:hover:translate-y-0"
            >
              {loading && <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />}
              <span>Xác nhận đơn vận chuyển</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ── Modal Xác nhận xóa ────────────────────────────────────────────
function DeleteModal({ order, onClose, onConfirm, loading }) {
  const isReturned = ['returned', 'cancelled'].includes(order.status) || ['returned', 'failed', 'cancelled'].includes(order.delivery_status);
  const [restoreStock, setRestoreStock] = useState(!isReturned); // đơn hoàn: mặc định false vì kho đã hoàn rồi

  return (
    <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-[400px] p-6 flex flex-col items-center text-center">
        <div className="w-12 h-12 rounded-full bg-error-container flex items-center justify-center mb-4">
          <span className="material-symbols-outlined text-error">delete_forever</span>
        </div>
        <h3 className="text-[17px] font-bold text-on-surface mb-1">Xác nhận xóa</h3>
        <p className="text-sm text-on-surface-variant mb-4">
          Bạn có chắc muốn xóa đơn hàng <span className="font-semibold text-on-surface">"{order.orderId}"</span> không? Hành động này không thể hoàn tác.
        </p>

        {isReturned ? (
          /* Đơn đã hoàn — kho đã được hoàn khi markAsReturned, không cần hoàn thêm */
          <div className="flex items-start gap-2.5 text-sm bg-[#fef9c3] text-[#854d0e] px-4 py-3 rounded-lg border border-[#fde68a] w-full mb-6 text-left">
            <span className="material-symbols-outlined text-[17px] flex-shrink-0 mt-0.5">info</span>
            <span>Đơn hàng này đã hoàn hoặc huỷ — nguyên liệu đã được <strong>hoàn vào kho</strong> trước đó. Xóa đơn sẽ không thay đổi tồn kho.</span>
          </div>
        ) : (
          /* Đơn hoàn thành — cho phép chọn hoàn kho hay không */
          <label className="flex items-center gap-2 text-sm text-on-surface-variant mb-6 cursor-pointer bg-surface-container-low px-4 py-2.5 rounded-lg border border-outline-variant/30 w-full hover:bg-surface-container transition-colors">
            <input
              type="checkbox"
              checked={restoreStock}
              onChange={(e) => setRestoreStock(e.target.checked)}
              className="rounded text-primary focus:ring-primary w-4 h-4 cursor-pointer"
            />
            <span className="flex-1 text-left font-medium">Khôi phục lại nguyên liệu vào kho</span>
          </label>
        )}

        <div className="flex justify-center gap-3 w-full">
          <button onClick={onClose} className="px-5 py-2 rounded-lg border border-outline-variant text-on-surface-variant text-sm font-semibold hover:bg-surface-container flex-1">Hủy</button>
          <button onClick={() => onConfirm(isReturned ? false : restoreStock)} disabled={loading} className="px-5 py-2 rounded-lg bg-error text-white text-sm font-semibold hover:opacity-90 disabled:opacity-50 flex items-center justify-center gap-2 flex-1">
            {loading && <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />}
            Xóa đơn hàng
          </button>
        </div>
      </div>
    </div>
  );
}

function MarkSeedingModal({ order, onClose, onConfirm, loading }) {
  const [cost, setCost] = useState('');
  const numericCost = Number(cost);
  const expectedPayout = Number(order.marketplace_reconciliation?.amount ?? order.total_price ?? 0);

  return (
    <div className="fixed inset-0 z-[110] bg-slate-950/50 backdrop-blur-[2px] flex items-center justify-center p-4">
      <div className="w-full max-w-lg overflow-hidden rounded-[24px] border border-white/80 bg-white shadow-2xl">
        <div className="flex items-start gap-3 border-b border-slate-200 px-6 py-5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-purple-100 text-purple-700">
            <span className="material-symbols-outlined">campaign</span>
          </div>
          <div className="min-w-0 flex-1">
            <h3 className="text-lg font-black text-slate-900">Đánh dấu đơn seeding</h3>
            <p className="mt-0.5 text-xs text-slate-500">Đơn #{order.orderId} · Shopee dự kiến thanh toán {formatPrice(expectedPayout)}</p>
          </div>
          <button type="button" onClick={onClose} className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700">
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>

        <div className="space-y-4 px-6 py-5">
          <label className="block">
            <span className="mb-1.5 block text-sm font-bold text-slate-800">Chi phí cho đơn seeding</span>
            <div className="relative">
              <input
                autoFocus
                type="number"
                min="1"
                step="1000"
                value={cost}
                onChange={event => setCost(event.target.value)}
                placeholder="Nhập số tiền"
                className="w-full rounded-xl border border-slate-300 px-4 py-3 pr-10 text-right font-mono text-base font-bold outline-none focus:border-purple-500 focus:ring-2 focus:ring-purple-100"
              />
              <span className="absolute right-4 top-1/2 -translate-y-1/2 text-sm font-bold text-slate-500">đ</span>
            </div>
          </label>

          <div className="rounded-2xl border border-purple-100 bg-purple-50/70 p-4 text-xs leading-5 text-slate-700">
            <p><strong>{numericCost > 0 ? formatPrice(numericCost) : 'Chi phí đã nhập'}</strong> sẽ bị trừ ngay khỏi tài sản chung.</p>
            <p>Nguyên vật liệu công thức sản phẩm được hoàn lại; vật liệu đóng gói/giao hàng vẫn được tính.</p>
            <p>Khoản Shopee thanh toán sau này vẫn cộng vào tài khoản Shopee, nhưng đơn không được tính vào doanh thu hệ thống.</p>
          </div>
        </div>

        <div className="flex justify-end gap-3 border-t border-slate-200 bg-slate-50 px-6 py-4">
          <button type="button" onClick={onClose} disabled={loading} className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-bold text-slate-600 hover:bg-white disabled:opacity-50">Hủy</button>
          <button type="button" onClick={() => onConfirm(numericCost)} disabled={loading || !Number.isFinite(numericCost) || numericCost <= 0} className="inline-flex items-center gap-2 rounded-xl bg-purple-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-purple-800 disabled:opacity-40">
            {loading && <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />}
            Xác nhận seeding
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Modal chi phí đơn hàng ──────────────────────────────────────────
function OrderCostModal({ order, productMap, onClose }) {
  const isCancelled = order.status === 'cancelled' || order.delivery_status === 'cancelled';
  const isReturned = order.status === 'returned'
    || ['returning', 'returned', 'failed'].includes(order.delivery_status);
  const itemRows = (order.items || []).map(item => {
    const unitCost = currentItemUnitCost(item, productMap);
    return { ...item, currentUnitCost: unitCost, lineCost: unitCost * (Number(item.quantity) || 0) };
  });
  const productCost = itemRows.reduce((sum, item) => sum + item.lineCost, 0);
  const isCustomOrder = Boolean(order.custom_group);
  const customOtherCost = isCustomOrder ? (Number(order.custom_other_cost) || 0) : 0;
  const packagingCost = isCustomOrder ? 0 : (Number(order.packaging_cost) || 0);
  const logisticsCost = Number(order.logistics_cost) || 0;
  const returnCost = Number(order.return_cost) || 0;
  const seedingCost = Number(order.seeding_cost) || 0;
  let countedCost = productCost + packagingCost + customOtherCost + logisticsCost;
  let countedRevenue = order.is_replacement || order.is_seeding ? 0 : (Number(order.total_price) || 0);
  let note = 'Giá vốn và các chi phí trực tiếp của đơn được trừ khỏi doanh thu.';

  if (isCancelled) {
    countedCost = 0;
    countedRevenue = 0;
    note = 'Đơn đã huỷ nên không được tính doanh thu hoặc chi phí vào báo cáo.';
  } else if (isReturned) {
    countedCost = returnCost;
    countedRevenue = 0;
    note = 'Đơn hoàn bị loại khỏi doanh thu và giá vốn; báo cáo chỉ trừ chi phí hoàn hàng.';
  } else if (order.is_seeding) {
    countedCost = packagingCost + logisticsCost + seedingCost;
    note = 'Đơn seeding không ghi nhận doanh thu và không tiêu hao nguyên vật liệu công thức; chỉ tính chi phí seeding, đóng gói và vận chuyển.';
  } else if (order.is_replacement) {
    note = 'Đơn giao bù không ghi nhận doanh thu; toàn bộ chi phí trực tiếp được tính là chi phí giao bù.';
  }

  const contribution = countedRevenue - countedCost;
  const contributionMargin = countedRevenue > 0 ? (contribution / countedRevenue) * 100 : null;
  const statusLabel = isCancelled ? 'Đã huỷ'
    : isReturned ? 'Đơn hoàn'
      : order.is_replacement ? 'Đơn giao bù'
        : order.is_seeding ? 'Đơn seeding' : 'Đơn bán hàng';
  const costRows = [
    ...(!order.is_seeding ? [['Giá vốn sản phẩm', productCost, 'inventory_2']] : []),
    ...(!isCustomOrder ? [['Chi phí đóng gói', packagingCost, 'package_2']] : []),
    ...(isCustomOrder && customOtherCost > 0 ? [['Chi phí khác', customOtherCost, 'receipt_long']] : []),
    ['Chi phí vận chuyển', logisticsCost, 'local_shipping'],
    ...(isReturned ? [['Chi phí hoàn hàng', returnCost, 'assignment_return']] : []),
    ...(order.is_seeding ? [['Chi phí seeding', seedingCost, 'featured_seasonal_and_gifts']] : []),
  ];

  return (
    <div className="fixed inset-0 z-[100] bg-slate-950/50 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-4">
      <div className="w-full max-w-4xl max-h-[94vh] rounded-[28px] bg-[#fbfcff] shadow-2xl overflow-hidden flex flex-col border border-white/80">
        <div className="px-5 sm:px-6 py-4.5 bg-white border-b border-slate-200/80 flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-md shadow-blue-200 flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined">request_quote</span>
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="font-black text-lg text-slate-900">Chi phí đơn hàng</h3>
              <span className="px-2 py-0.5 rounded-full bg-slate-100 text-[10px] uppercase tracking-wide font-black text-slate-600">{statusLabel}</span>
            </div>
            <p className="text-xs text-slate-500 truncate"><span className="font-mono font-bold text-slate-700">#{order.orderId}</span><span className="mx-1.5 text-slate-300">•</span>{order.source || 'Khác'}</p>
          </div>
          <button type="button" onClick={onClose} className="w-9 h-9 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-500 flex items-center justify-center cursor-pointer shadow-sm" aria-label="Đóng">
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>

        <div className="overflow-y-auto p-4 sm:p-6 space-y-5">
          <div className="grid sm:grid-cols-[1.35fr_1fr] gap-3">
            <div className={`relative overflow-hidden rounded-3xl p-5 text-white ${contribution >= 0 ? 'bg-gradient-to-br from-emerald-600 to-teal-700' : 'bg-gradient-to-br from-rose-600 to-red-700'}`}>
              <div className="absolute -right-8 -top-10 w-36 h-36 rounded-full bg-white/10" />
              <div className="absolute right-12 -bottom-14 w-28 h-28 rounded-full bg-white/10" />
              <div className="relative">
                <p className="text-[11px] font-black uppercase tracking-[0.14em] text-white/75">Lợi nhuận đóng góp</p>
                <p className="mt-2 font-mono text-2xl sm:text-3xl font-black tracking-tight">{formatPrice(contribution)}</p>
                <div className="mt-3 flex items-center gap-2 text-xs font-bold">
                  {contributionMargin !== null && <span className="rounded-full bg-white/15 border border-white/20 px-2.5 py-1">Biên {contributionMargin.toFixed(1)}%</span>}
                  <span className="text-white/70">sau chi phí trực tiếp</span>
                </div>
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-1 gap-3">
              <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3.5 shadow-sm flex sm:items-center sm:justify-between gap-2">
                <div><p className="text-[10px] font-black uppercase tracking-wide text-slate-400">Doanh thu ghi nhận</p><p className="mt-1 font-mono text-base font-black text-slate-900">{formatPrice(countedRevenue)}</p></div>
                <span className="hidden sm:flex w-9 h-9 rounded-xl bg-blue-50 text-blue-600 items-center justify-center"><span className="material-symbols-outlined text-[19px]">trending_up</span></span>
              </div>
              <div className="rounded-2xl border border-rose-200 bg-white px-4 py-3.5 shadow-sm flex sm:items-center sm:justify-between gap-2">
                <div><p className="text-[10px] font-black uppercase tracking-wide text-rose-500">Chi phí bị trừ</p><p className="mt-1 font-mono text-base font-black text-rose-700">{formatPrice(countedCost)}</p></div>
                <span className="hidden sm:flex w-9 h-9 rounded-xl bg-rose-50 text-rose-600 items-center justify-center"><span className="material-symbols-outlined text-[19px]">trending_down</span></span>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-blue-100 bg-blue-50/70 px-4 py-3 flex gap-2.5 text-xs text-blue-900">
            <span className="material-symbols-outlined text-[18px] text-blue-600 shrink-0">info</span>
            <p className="leading-relaxed">{note}</p>
          </div>

          <div className="grid lg:grid-cols-[1.3fr_0.9fr] gap-4 items-start">
          <section className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="mb-3 flex items-center justify-between gap-3">
              <div>
                <h4 className="text-sm font-black text-slate-900">Giá vốn sản phẩm</h4>
                <p className="text-[11px] text-slate-400 mt-0.5">Theo công thức và giá nguyên liệu hiện tại</p>
              </div>
              <span className="font-mono text-sm font-black text-slate-900 bg-slate-100 px-2.5 py-1 rounded-lg">{formatPrice(productCost)}</span>
            </div>
            <div className="border border-slate-100 rounded-2xl overflow-hidden divide-y divide-slate-100 bg-slate-50/60">
              {isCustomOrder ? (
                <div className="flex items-center gap-3 p-3">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary-container text-primary"><span className="material-symbols-outlined text-[17px]">folder_special</span></span>
                  <div className="min-w-0 flex-1"><p className="truncate text-[13px] font-bold text-slate-900">{order.custom_group}</p><p className="text-[10px] font-bold uppercase tracking-wide text-primary">Đơn custom · {itemRows.reduce((sum, item) => sum + (Number(item.quantity) || 0), 0)} sản phẩm</p></div>
                  <p className="shrink-0 font-mono text-sm font-black text-slate-800">{formatPrice(productCost)}</p>
                </div>
              ) : itemRows.length ? itemRows.map((item, index) => (
                <div key={`${item.sku_id || item.product_id}-${index}`} className="p-3 flex items-center gap-3 hover:bg-white transition-colors">
                  <span className="w-7 h-7 rounded-lg bg-white border border-slate-200 text-[11px] font-black text-slate-500 flex items-center justify-center shrink-0">{index + 1}</span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] font-bold text-slate-900 truncate">{item.product_name}</p>
                    <p className="text-[11px] text-slate-500 truncate">
                      {item.sku_label || 'Mặc định'} · {formatPrice(item.currentUnitCost)} / sản phẩm
                      {Array.isArray(item.material_overrides) && <span className="ml-1.5 text-violet-600 font-bold">Công thức riêng</span>}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-mono text-sm font-black text-slate-800">{formatPrice(item.lineCost)}</p>
                    <span className="text-[10px] font-bold text-slate-400">SL: {item.quantity}</span>
                  </div>
                </div>
              )) : <p className="p-4 text-sm text-slate-400 text-center">Đơn không có sản phẩm</p>}
            </div>
          </section>

          <section className="rounded-3xl border border-slate-200 bg-white shadow-sm overflow-hidden">
            <div className="px-4 py-3.5 border-b border-slate-100">
              <h4 className="text-sm font-black text-slate-900">Các khoản khấu trừ</h4>
              <p className="text-[11px] text-slate-400 mt-0.5">Chi tiết cấu thành chi phí của đơn</p>
            </div>
            <div className="px-4 py-1">
            {costRows.map(([label, value, icon]) => (
              <div key={label} className="py-3 flex items-center justify-between gap-3 border-b border-slate-100 last:border-0 text-sm">
                <span className="text-slate-600 flex items-center gap-2 min-w-0"><span className="w-7 h-7 rounded-lg bg-slate-50 text-slate-500 flex items-center justify-center shrink-0"><span className="material-symbols-outlined text-[16px]">{icon}</span></span><span className="truncate">{label}</span></span>
                <span className={`font-mono font-bold shrink-0 ${value < 0 ? 'text-emerald-600' : 'text-slate-900'}`}>{formatPrice(value)}</span>
              </div>
            ))}
            </div>
            <div className="px-4 py-4 flex items-center justify-between gap-4 bg-slate-900 text-white">
              <span className="text-sm font-bold">Tổng được tính</span>
              <span className="font-mono text-lg font-black">{formatPrice(countedCost)}</span>
            </div>
          </section>
          </div>

          <p className="text-[11px] leading-relaxed text-slate-400 text-center px-3">Chi phí quảng cáo và affiliate được tổng hợp theo kỳ trên Dashboard nên chưa phân bổ vào từng đơn hàng.</p>
        </div>
      </div>
    </div>
  );
}

function RefundModal({ order, onClose, onConfirm, loading }) {
  const [refundTransactionId, setRefundTransactionId] = useState('');
  const [error, setError] = useState('');

  const submit = (event) => {
    event.preventDefault();
    const value = refundTransactionId.trim();
    if (value.length < 3) {
      setError('Vui lòng nhập mã giao dịch chuyển hoàn tiền.');
      return;
    }
    onConfirm(value);
  };

  return (
    <div className="fixed inset-0 z-[70] bg-black/45 backdrop-blur-sm flex items-center justify-center p-4">
      <form onSubmit={submit} className="w-full max-w-md rounded-2xl bg-white shadow-2xl overflow-hidden">
        <div className="p-5 border-b border-stone-100">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined">currency_exchange</span>
            </div>
            <div>
              <h3 className="font-bold text-stone-900">Xác nhận đã hoàn tiền</h3>
              <p className="text-xs text-stone-500 mt-1">Đơn #{order.orderId} · {formatPrice(order.total_price)}</p>
            </div>
          </div>
        </div>
        <div className="p-5 space-y-4">
          <p className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-3">
            Chỉ xác nhận sau khi bạn đã chuyển tiền thật cho khách. Thao tác này không tự chuyển tiền.
          </p>
          <div>
            <label className="block text-xs font-bold text-stone-700 mb-1.5">Mã giao dịch hoàn tiền *</label>
            <input
              autoFocus
              value={refundTransactionId}
              onChange={(event) => { setRefundTransactionId(event.target.value); setError(''); }}
              placeholder="Ví dụ: FT260923..."
              maxLength={120}
              className="w-full px-3 py-2.5 rounded-xl border border-stone-300 text-sm font-mono outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
            />
            {error && <p className="mt-1.5 text-xs text-rose-600">{error}</p>}
          </div>
        </div>
        <div className="px-5 pb-5 flex justify-end gap-2">
          <button type="button" onClick={onClose} disabled={loading} className="px-4 py-2 text-sm font-bold text-stone-600 hover:bg-stone-100 rounded-xl">Đóng</button>
          <button type="submit" disabled={loading} className="px-4 py-2 text-sm font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl disabled:opacity-60 flex items-center gap-2">
            {loading && <span className="w-3.5 h-3.5 border-2 border-white/35 border-t-white rounded-full animate-spin" />}
            Đã hoàn tiền
          </button>
        </div>
      </form>
    </div>
  );
}

function ReturnModal({ order, defaultReturnCost, onClose, onConfirm, loading }) {
  const [localReturnCost, setLocalReturnCost] = useState(defaultReturnCost || 0);

  return (
    <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-[440px] p-6 flex flex-col items-center text-center">
        <div className="w-14 h-14 rounded-full bg-[#fef3c7] flex items-center justify-center mb-4">
          <span className="material-symbols-outlined text-[#d97706] text-[28px]">assignment_return</span>
        </div>
        <h3 className="text-[17px] font-bold text-on-surface mb-1">Xác nhận đơn hàng bị hoàn</h3>
        <p className="text-sm text-on-surface-variant mb-5">
          Đơn hàng <span className="font-semibold text-on-surface">"{order.orderId}"</span> sẽ bị đánh dấu là <strong>Bị hoàn</strong>.
          Nguyên liệu sẽ được hoàn trả vào kho.
        </p>

        <div className="w-full space-y-2 mb-6">
          <div className="flex items-center justify-between bg-surface-container-low px-4 py-3 rounded-lg border border-outline-variant/30">
            <span className="text-[13px] text-on-surface-variant font-medium">Doanh thu đơn hàng</span>
            <span className="text-[14px] font-bold text-on-surface font-mono">{formatPrice(order.total_price)}</span>
          </div>
          <div className="flex items-center justify-between bg-[#fef3c7] px-4 py-3 rounded-lg border border-[#fde68a]">
            <span className="text-[13px] text-[#92400e] font-medium flex items-center gap-1">
              <span className="material-symbols-outlined text-[15px]">payments</span>
              Chi phí hoàn hàng
            </span>
            <div className="flex items-center gap-1">
              <input
                type="number"
                min="0"
                value={localReturnCost}
                onChange={(e) => setLocalReturnCost(Number(e.target.value))}
                className="w-24 text-right bg-transparent border-b border-[#d97706]/30 text-[#d97706] font-bold font-mono focus:outline-none focus:border-[#d97706] [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
              />
              <span className="text-[14px] font-bold text-[#d97706] font-mono">đ</span>
            </div>
          </div>
          <div className="flex items-center justify-between bg-[#fee2e2] px-4 py-3 rounded-lg border border-[#fca5a5]">
            <span className="text-[13px] text-[#991b1b] font-semibold">Tổng thiệt hại</span>
            <span className="text-[15px] font-bold text-[#dc2626] font-mono">{formatPrice(order.total_price + localReturnCost)}</span>
          </div>
        </div>

        <div className="flex justify-center gap-3 w-full">
          <button onClick={onClose} className="px-5 py-2 rounded-lg border border-outline-variant text-on-surface-variant text-sm font-semibold hover:bg-surface-container flex-1">Hủy</button>
          <button
            onClick={() => onConfirm(localReturnCost)}
            disabled={loading}
            className="px-5 py-2 rounded-lg bg-[#d97706] text-white text-sm font-semibold hover:opacity-90 disabled:opacity-50 flex items-center justify-center gap-2 flex-1"
          >
            {loading && <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />}
            Xác nhận hoàn đơn
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Modal Nạp tiền nhanh vào Tài sản chung ────────────────────────
function DepositModal({ requiredAmount, onClose, onSuccess }) {
  const [amount, setAmount] = useState(requiredAmount || '');
  const [note, setNote] = useState('Nạp tiền trả phí đơn hàng');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!amount || amount <= 0) return setError('Số tiền nạp phải lớn hơn 0');
    setError('');
    setLoading(true);
    try {
      await fundService.deposit({ amount: Number(amount), note });
      onSuccess();
    } catch (err) {
      setError(err.response?.data?.message || 'Có lỗi xảy ra khi nạp tiền');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
      <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-[400px] flex flex-col animate-[fadeIn_0.15s_ease]">
        <div className="px-5 py-4 border-b border-outline-variant/30 flex items-center justify-between bg-error-container/20 rounded-t-2xl">
          <h3 className="font-bold text-[16px] text-error flex items-center gap-2">
            <span className="material-symbols-outlined text-[20px]">account_balance_wallet</span>
            Số dư không đủ!
          </h3>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-surface-container transition-colors">
            <span className="material-symbols-outlined text-[20px] text-on-surface-variant">close</span>
          </button>
        </div>
        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <p className="text-[13px] text-on-surface-variant">
            Tài sản chung hiện không đủ để trả chi phí của đơn hàng này. Vui lòng nạp thêm tối thiểu <span className="font-bold text-error">{formatPrice(requiredAmount)}</span> để tiếp tục lưu đơn.
          </p>
          {error && <div className="p-3 bg-error-container text-error rounded-lg text-[13px] font-medium">{error}</div>}
          <div>
            <label className="block text-[13px] font-bold text-on-surface-variant mb-2">Số tiền nạp (đ) *</label>
            <input type="number" value={amount} onChange={e => setAmount(e.target.value)} required min="1"
              className="w-full border border-outline-variant rounded-lg px-4 py-2.5 text-[15px] focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary font-mono font-bold" />
          </div>
          <div>
            <label className="block text-[13px] font-bold text-on-surface-variant mb-2">Ghi chú</label>
            <input type="text" value={note} onChange={e => setNote(e.target.value)}
              className="w-full border border-outline-variant rounded-lg px-4 py-2.5 text-[14px] focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary" />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={onClose} className="px-4 py-2 rounded-lg text-on-surface-variant text-[13px] font-bold hover:bg-surface-container">Hủy bỏ</button>
            <button type="submit" disabled={loading} className="px-5 py-2 rounded-lg bg-primary text-white text-[13px] font-bold hover:opacity-90 disabled:opacity-50 flex items-center gap-2">
              {loading && <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />}
              Nạp tiền & Lưu đơn
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ── Component chính ───────────────────────────────────────────────
export default function OrderManagement() {
  const [orders, setOrders] = useState([]);
  const [products, setProducts] = useState([]);
  const productCostMap = useMemo(() => {
    const map = new Map();
    products.forEach(product => {
      map.set(String(product._id), product);
      map.set(String(product.productId), product);
    });
    return map;
  }, [products]);
  const [loading, setLoading] = useState(true);
  const [currentPage, setCurrentPage] = useState(1);
  const [modal, setModal] = useState(null); // null | { type: 'add'|'edit'|'delete'|'return', data? }
  const [actionLoading, setActionLoading] = useState(false);
  const [settlingOrderId, setSettlingOrderId] = useState(null);
  const [toast, setToast] = useState(null);
  const [returnCostConfig, setReturnCostConfig] = useState({});
  // Date filter
  const [datePreset, setDatePreset] = useState('thisMonth');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  // Source filter
  const [sourceFilter, setSourceFilter] = useState('all');
  // Status filter
  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'completed' | 'returned'
  // Shipping filter
  const [shippingFilter, setShippingFilter] = useState('all'); // 'all' | 'express'
  // Smart status filter (website / smart-tracking orders)
  const [smartStatusFilter, setSmartStatusFilter] = useState('all');
  // Search from URL
  const [searchParams] = useSearchParams();
  const searchQuery = searchParams.get('q') || '';

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, datePreset, customFrom, customTo, sourceFilter, statusFilter, shippingFilter, smartStatusFilter]);

  const showToast = (message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3000);
  };

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const [resOrders, resProducts, resCustomProducts, resReturnCost] = await Promise.all([
        orderService.getOrders(),
        productService.getProducts({ type: 'sellable' }),
        productService.getProducts({ type: 'custom' }),
        systemConfigService.getConfig('return_cost_per_platform'),
      ]);
      setOrders(resOrders.data.data);
      if (resProducts.data.success) setProducts([...(resProducts.data.data || []), ...(resCustomProducts.data?.data || [])]);
      if (resReturnCost && resReturnCost.success && resReturnCost.data.value) {
        try {
          setReturnCostConfig(JSON.parse(resReturnCost.data.value));
        } catch(e) {
          setReturnCostConfig({});
        }
      }
    } catch {
      showToast('Không thể tải dữ liệu', 'error');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  // Show webhook/scheduler changes without requiring a full page reload.
  useEffect(() => {
    if (loading || modal) return;
    let disposed = false;
    let inFlight = false;
    const refreshOrders = async () => {
      if (document.visibilityState !== 'visible' || inFlight) return;
      inFlight = true;
      try {
        const response = await orderService.getOrders();
        if (!disposed && response.data?.success) setOrders(response.data.data);
      } catch {
        // Keep the current list on a temporary connection failure.
      } finally {
        inFlight = false;
      }
    };
    const timer = window.setInterval(refreshOrders, 30000);
    window.addEventListener('focus', refreshOrders);
    return () => {
      disposed = true;
      window.clearInterval(timer);
      window.removeEventListener('focus', refreshOrders);
    };
  }, [loading, modal]);

  const handleSave = (savedOrder, options = {}) => {
    setModal(options.keepOpen && savedOrder?._id ? { type: 'edit', data: savedOrder } : null);
    showToast(modal?.type === 'edit' ? 'Đã cập nhật đơn hàng' : 'Đã tạo đơn hàng mới');
    fetchData();
  };

  const handleDelete = async (restoreStock) => {
    setActionLoading(true);
    try {
      await orderService.deleteOrder(modal.data._id, restoreStock);
      showToast('Đã xóa đơn hàng');
      setModal(null);
      fetchData();
    } catch {
      showToast('Xóa thất bại', 'error');
    } finally {
      setActionLoading(false);
    }
  };

  const handleReturn = async (returnCostValue) => {
    setActionLoading(true);
    try {
      const res = await orderService.markAsReturned(modal.data._id, returnCostValue);
      showToast(res.data?.message || 'Đã đánh dấu đơn hàng bị hoàn');
      setModal(null);
      fetchData();
    } catch (err) {
      showToast(err.response?.data?.message || 'Thất bại', 'error');
    } finally {
      setActionLoading(false);
    }
  };

  const handleMarkSeeding = async (seedingCost) => {
    setActionLoading(true);
    try {
      const response = await orderService.markAsSeeding(modal.data._id, seedingCost);
      showToast(response.data?.message || 'Đã đánh dấu đơn seeding.');
      setModal(null);
      await fetchData();
    } catch (error) {
      showToast(error.response?.data?.message || 'Không thể đánh dấu đơn seeding.', 'error');
    } finally {
      setActionLoading(false);
    }
  };

  const handleRefund = async (refundTransactionId) => {
    setActionLoading(true);
    try {
      const res = await orderService.markAsRefunded(modal.data._id, refundTransactionId);
      showToast(res.data?.message || 'Đã ghi nhận hoàn tiền cho khách.');
      setModal(null);
      fetchData();
    } catch (err) {
      showToast(err.response?.data?.message || 'Không thể ghi nhận hoàn tiền.', 'error');
    } finally {
      setActionLoading(false);
    }
  };

  const handleMarketplaceSettlement = async (order, amount) => {
    const confirmed = window.confirm(
      `Xác nhận đã đối soát ${formatPrice(amount)} cho đơn #${order.orderId}?\n\n${amount < 0 ? `Số dư Shopee sẽ giảm ${formatPrice(Math.abs(amount))}.` : 'Doanh thu sẽ được ghi nhận vào tài khoản Shopee.'}`
    );
    if (!confirmed) return;

    setSettlingOrderId(order._id);
    try {
      const response = await orderService.markMarketplaceSettled(order._id, amount);
      showToast(response.data?.message || 'Đã ghi nhận Shopee thanh toán.');
      await fetchData();
    } catch (error) {
      showToast(error.response?.data?.message || 'Không thể ghi nhận thanh toán Shopee.', 'error');
    } finally {
      setSettlingOrderId(null);
    }
  };

  // Filtered orders theo bộ lọc tìm kiếm, thời gian & nguồn (KHÔNG lọc theo trạng thái)
  const normalizedSearchQuery = searchQuery.trim().toLocaleLowerCase('vi');
  const matchesOrderSearch = useCallback((order) => {
    if (!normalizedSearchQuery) return true;

    const searchableValues = [
      order.orderId,
      order._id,
      order.pancake_order_id,
      order.customer_name,
      order.customer_phone,
      order.customer_address,
      order.tracking_number,
      order.custom_group,
      ...(order.items || []).flatMap(item => [
        item.product_name,
        item.productId,
        item.sku_id,
        item.sku_label,
      ]),
    ];

    return searchableValues.some(value => String(value || '').toLocaleLowerCase('vi').includes(normalizedSearchQuery));
  }, [normalizedSearchQuery]);

  const baseFilteredOrders = orders.filter(o => {
    // Tìm kiếm trên toàn bộ đơn hàng, không bị giới hạn bởi các bộ lọc đang chọn.
    if (normalizedSearchQuery) return matchesOrderSearch(o);

    // Lọc theo nguồn
    const orderSource = o.source || 'khác';
    if (sourceFilter !== 'all' && orderSource !== sourceFilter) return false;

    // Lọc theo thời gian
    const d = new Date(o.ordered_at);
    const now = new Date();
    if (datePreset === 'today') return d.toDateString() === now.toDateString();
    if (datePreset === 'thisWeek') {
      const startOfWeek = new Date(now);
      startOfWeek.setDate(now.getDate() - (now.getDay() === 0 ? 6 : now.getDay() - 1));
      startOfWeek.setHours(0, 0, 0, 0);
      return d >= startOfWeek;
    }
    if (datePreset === 'thisMonth') return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
    if (datePreset === 'lastMonth') {
      const startOfLastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const endOfLastMonth = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999);
      return d >= startOfLastMonth && d <= endOfLastMonth;
    }
    if (datePreset === 'thisYear') return d.getFullYear() === now.getFullYear();
    if (datePreset === 'custom') {
      const from = customFrom ? new Date(customFrom) : null;
      const to = customTo ? new Date(new Date(customTo).setHours(23, 59, 59, 999)) : null;
      if (from && d < from) return false;
      if (to && d > to) return false;
      return true;
    }
    return true; // 'all'
  });

  // Lọc thêm theo trạng thái & hình thức vận chuyển để hiển thị trên bảng
  const filteredOrders = baseFilteredOrders.filter(o => {
    if (normalizedSearchQuery) return true;

    // Lọc theo hình thức giao hàng: CHỈ đơn Website hỏa tốc CHƯA ĐƯỢC CHẤP NHẬN (chờ xác nhận)
    if (shippingFilter === 'express') {
      const isWebsiteExpressPending = 
        o.source === 'website' && 
        o.shippingMethod === 'express' && 
        (!o.delivery_status || o.delivery_status === 'pending');
      if (!isWebsiteExpressPending) return false;
    }

    // Lọc theo trạng thái thông minh (đơn website / có link theo dõi)
    if (!matchesSmartStatus(o, smartStatusFilter)) return false;

    // Lọc theo trạng thái
    if (statusFilter !== 'all') {
      const s = o.status || 'completed';
      const d = o.delivery_status;
      if (statusFilter === 'cancelled') {
        return s === 'cancelled' || d === 'cancelled';
      }
      if (statusFilter === 'returned') {
        return s === 'returned' || ['returning', 'returned', 'failed'].includes(d);
      }
      if (statusFilter === 'pending') {
        return isAwaitingApprovalOrPayment(o);
      }
      if (statusFilter === 'completed') {
        return s === 'completed' && !isAwaitingApprovalOrPayment(o);
      }
      return s === statusFilter;
    }
    return true;
  });

  // Đếm số đơn hỏa tốc Website chưa được chấp nhận (chờ duyệt)
  const pendingExpressCount = baseFilteredOrders.filter(o =>
    o.source === 'website' &&
    o.shippingMethod === 'express' &&
    (!o.delivery_status || o.delivery_status === 'pending')
  ).length;

  // Stats — tính trên baseFilteredOrders (không bị ảnh hưởng bởi tab trạng thái)
  const activeOrders = baseFilteredOrders.filter(o => o.status !== 'returned' && o.status !== 'cancelled' && !['returning', 'returned', 'failed', 'cancelled'].includes(o.delivery_status));
  const normalActiveOrders = activeOrders.filter(o => !o.is_replacement && !o.is_seeding);
  const returnedOrders  = baseFilteredOrders.filter(o => o.status === 'returned' || ['returning', 'returned', 'failed'].includes(o.delivery_status));
  const totalRevenue = normalActiveOrders.reduce((s, o) => s + (o.total_price || 0), 0);
  const totalItems   = normalActiveOrders.reduce((s, o) => s + (o.items?.reduce((a, i) => a + i.quantity, 0) || 0), 0);
  const totalCost    = activeOrders.reduce((s, o) => s + (o.is_seeding
    ? (o.seeding_cost || 0) + (o.logistics_cost || 0) + (o.packaging_cost || 0)
    : (o.items?.reduce((a, i) => a + currentItemUnitCost(i, productCostMap) * i.quantity, 0) || 0) + (o.logistics_cost || 0) + (o.custom_group ? (o.custom_other_cost || 0) : (o.packaging_cost || 0))), 0)
                     + returnedOrders.reduce((s, o) => s + (o.return_cost || 0), 0); // thêm chi phí hoàn
  const totalProfit  = totalRevenue - totalCost;
  const profitMargin = totalRevenue > 0 ? ((totalProfit / totalRevenue) * 100).toFixed(1) : 0;
  const totalReturned = returnedOrders.length;

  const ITEMS_PER_PAGE = 20;
  const totalPages = Math.ceil(filteredOrders.length / ITEMS_PER_PAGE);
  const currentOrders = filteredOrders.slice((currentPage - 1) * ITEMS_PER_PAGE, currentPage * ITEMS_PER_PAGE);

  return (
    <Layout>
      {/* Toast */}
      {toast && (
        <div className={`fixed bottom-6 right-6 px-5 py-3 rounded-xl shadow-lg text-sm font-semibold z-50 animate-[toastIn_0.3s_ease] ${toast.type === 'error' ? 'bg-error-container text-on-error-container' : 'bg-[#d1fae5] text-[#059669]'}`}>
          {toast.message}
        </div>
      )}

      {/* Modals */}
      {modal?.type === 'add' && (
        <OrderModal products={products} onClose={() => setModal(null)} onSave={handleSave} />
      )}
      {modal?.type === 'add_replacement' && (
        <OrderModal products={products} onClose={() => setModal(null)} onSave={handleSave} isReplacementMode={true} />
      )}
      {modal?.type === 'add_seeding' && (
        <OrderModal products={products} onClose={() => setModal(null)} onSave={handleSave} isSeedingMode={true} />
      )}
      {modal?.type === 'edit' && (
        <OrderModal
          order={modal.data}
          products={products}
          onClose={() => setModal(null)}
          onSave={handleSave}
          onStatusSaved={updatedOrder => {
            setOrders(current => current.map(order => order._id === updatedOrder._id ? { ...updatedOrder, tracking_token: order.tracking_token } : order));
            setModal(current => current?.data?._id === updatedOrder._id ? { ...current, data: { ...updatedOrder, tracking_token: current.data.tracking_token } } : current);
          }}
          onTrackingCreated={updatedOrder => {
            const tracking = {
              tracking_enabled: updatedOrder.tracking_enabled, tracking_token: updatedOrder.tracking_token,
              status: updatedOrder.status, delivery_status: updatedOrder.delivery_status, updatedAt: updatedOrder.updatedAt,
            };
            setModal(current => ({ ...current, data: { ...current.data, ...tracking } }));
            setOrders(current => current.map(order => order._id === updatedOrder._id ? { ...order, ...tracking } : order));
          }}
          onDelete={() => setModal({ type: 'delete', data: modal.data })}
          onMarkReturn={() => setModal({ type: 'return', data: modal.data })}
          onMarkSeeding={() => setModal({ type: 'seeding', data: modal.data })}
          onMaterialsSaved={updatedOrder => {
            setOrders(current => current.map(order => order._id === updatedOrder._id ? { ...updatedOrder, tracking_token: order.tracking_token } : order));
            setModal(current => ({ ...current, data: { ...updatedOrder, tracking_token: current.data.tracking_token } }));
            showToast('Đã đổi nguyên liệu và cập nhật tồn kho');
          }}
          isReplacementMode={modal.data?.is_replacement}
          isSeedingMode={modal.data?.is_seeding}
        />
      )}
      {modal?.type === 'delete' && (
        <DeleteModal order={modal.data} onClose={() => setModal(null)} onConfirm={handleDelete} loading={actionLoading} />
      )}
      {modal?.type === 'seeding' && (
        <MarkSeedingModal
          order={modal.data}
          onClose={() => setModal(null)}
          onConfirm={handleMarkSeeding}
          loading={actionLoading}
        />
      )}
      {modal?.type === 'cost' && (
        <OrderCostModal order={modal.data} productMap={productCostMap} onClose={() => setModal(null)} />
      )}
      {modal?.type === 'return' && (
        <ReturnModal
          order={modal.data}
          defaultReturnCost={returnCostConfig[modal.data.source || 'khác'] || 0}
          onClose={() => setModal(null)}
          onConfirm={handleReturn}
          loading={actionLoading}
        />
      )}
      {modal?.type === 'refund' && (
        <RefundModal
          order={modal.data}
          onClose={() => setModal(null)}
          onConfirm={handleRefund}
          loading={actionLoading}
        />
      )}

      <div className="space-y-6">
        {/* Header Trang */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div>
            <div className="flex items-center gap-3">
              <h2 className="text-2xl font-bold text-stone-900 tracking-tight">Quản lý Đơn hàng</h2>
              <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-stone-100 text-stone-600 border border-stone-200">
                {orders.length} đơn
              </span>
            </div>
            <p className="text-stone-500 mt-1 text-sm">Theo dõi, điều phối và xử lý toàn bộ đơn hàng từ các kênh bán</p>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            <button
              onClick={() => setModal({ type: 'add_replacement' })}
              className="flex items-center gap-1.5 px-4 py-2 bg-red-50 hover:bg-red-100 text-red-700 rounded-xl transition-all font-bold text-xs border border-red-200 shadow-2xs cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]">local_shipping</span>
              <span>Tạo đơn giao bù</span>
            </button>
            <button
              onClick={() => setModal({ type: 'add' })}
              className="flex items-center gap-1.5 px-5 py-2.5 bg-primary hover:bg-primary/90 text-white rounded-xl transition-all shadow-sm font-bold text-xs shadow-primary/20 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]">add</span>
              <span>Tạo đơn hàng mới</span>
            </button>
          </div>
        </div>

        {/* 4 Thẻ KPI Thống Kê */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { 
              label: 'Tổng đơn hàng', 
              value: loading ? null : filteredOrders.length, 
              icon: 'receipt_long', 
              color: 'text-primary', 
              bg: 'bg-blue-50/70',
              border: 'border-blue-200/80',
              sub: pendingExpressCount > 0 ? `${pendingExpressCount} hỏa tốc chờ duyệt` : 'Toàn bộ đơn hàng'
            },
            { 
              label: 'Sản phẩm bán ra', 
              value: loading ? null : totalItems.toLocaleString('vi-VN'), 
              icon: 'inventory_2', 
              color: 'text-emerald-700', 
              bg: 'bg-emerald-50/70',
              border: 'border-emerald-200/80',
              sub: 'Tổng số lượng ly nến'
            },
            { 
              label: 'Doanh thu thực tế', 
              value: loading ? null : formatPrice(totalRevenue), 
              icon: 'payments', 
              color: 'text-amber-800', 
              bg: 'bg-amber-50/70',
              border: 'border-amber-200/80',
              sub: totalReturned > 0 ? `${totalReturned} đơn hoàn` : 'Doanh thu ròng'
            },
            { 
              label: 'Lợi nhuận gộp', 
              value: loading ? null : formatPrice(totalProfit), 
              icon: 'trending_up', 
              color: totalProfit >= 0 ? 'text-emerald-700' : 'text-red-600', 
              bg: totalProfit >= 0 ? 'bg-emerald-50/70' : 'bg-red-50/70',
              border: totalProfit >= 0 ? 'border-emerald-200/80' : 'border-red-200/80',
              sub: `${profitMargin}% tỷ suất biên`
            },
          ].map(card => (
            <div key={card.label} className="bg-white rounded-2xl p-4 sm:p-5 shadow-2xs border border-stone-200/90 flex items-center justify-between hover:shadow-xs transition-all">
              <div>
                <p className="text-stone-500 text-xs font-semibold mb-1">{card.label}</p>
                <h3 className={`text-[22px] font-black leading-none font-mono ${card.color}`}>
                  {loading ? (
                    <span className="inline-block w-24 h-7 bg-stone-100 rounded-lg animate-pulse" />
                  ) : (
                    card.value
                  )}
                </h3>
                {card.sub && !loading && (
                  <p className="text-[11px] text-stone-400 font-medium mt-1.5">{card.sub}</p>
                )}
              </div>
              <div className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 border ${card.bg} ${card.border}`}>
                <span className={`material-symbols-outlined text-[24px] ${card.color}`}>{card.icon}</span>
              </div>
            </div>
          ))}
        </div>

        {/* Thanh Lọc và Tìm Kiếm */}
        <div className="bg-white rounded-2xl shadow-2xs border border-stone-200/90 p-4 sm:p-5 space-y-4">
          {/* Tầng 1: Lọc thời gian, Nguồn đơn & Số lượng kết quả */}
          <div className="flex flex-wrap items-center justify-between gap-4 pb-3 border-b border-stone-100">
            <div className="flex flex-wrap items-center gap-4">
              {/* Lọc thời gian */}
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-stone-600 flex items-center gap-1">
                  <span className="material-symbols-outlined text-[16px] text-stone-400">calendar_month</span>
                  Thời gian:
                </span>
                <select
                  value={datePreset}
                  onChange={(e) => { setDatePreset(e.target.value); setCurrentPage(1); }}
                  className="border border-stone-200 rounded-xl px-3 py-1.5 text-xs font-bold bg-stone-50/70 text-stone-800 focus:outline-none focus:border-primary cursor-pointer"
                >
                  <option value="all">Tất cả thời gian</option>
                  <option value="today">Hôm nay</option>
                  <option value="thisWeek">Tuần này</option>
                  <option value="thisMonth">Tháng này</option>
                  <option value="lastMonth">Tháng trước</option>
                  <option value="thisYear">Năm nay</option>
                  <option value="custom">Khoảng tuỳ chỉnh...</option>
                </select>

                {datePreset === 'custom' && (
                  <div className="flex items-center gap-1.5 ml-1">
                    <input
                      type="date"
                      value={customFrom}
                      onChange={e => { setCustomFrom(e.target.value); setCurrentPage(1); }}
                      className="border border-stone-200 rounded-xl px-2.5 py-1 text-xs text-stone-800 focus:outline-none focus:border-primary"
                    />
                    <span className="text-stone-400 text-xs">—</span>
                    <input
                      type="date"
                      value={customTo}
                      onChange={e => { setCustomTo(e.target.value); setCurrentPage(1); }}
                      className="border border-stone-200 rounded-xl px-2.5 py-1 text-xs text-stone-800 focus:outline-none focus:border-primary"
                    />
                  </div>
                )}
              </div>

              {/* Lọc nguồn */}
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-stone-600 flex items-center gap-1">
                  <span className="material-symbols-outlined text-[16px] text-stone-400">storefront</span>
                  Kênh bán:
                </span>
                <select
                  value={sourceFilter}
                  onChange={(e) => { setSourceFilter(e.target.value); setCurrentPage(1); }}
                  className="border border-stone-200 rounded-xl px-3 py-1.5 text-xs font-bold bg-stone-50/70 text-stone-800 focus:outline-none focus:border-primary cursor-pointer"
                >
                  <option value="all">Tất cả kênh</option>
                  <option value="shopee">Shopee</option>
                  <option value="tiktok">TikTok</option>
                  <option value="website">Website</option>
                  <option value="pos">POS (Quầy)</option>
                  <option value="facebook">Facebook</option>
                  <option value="instagram">Instagram</option>
                  <option value="khác">Khác</option>
                </select>
              </div>

              {/* Lọc trạng thái thông minh */}
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-stone-600 flex items-center gap-1" title="Áp dụng cho đơn website hoặc đơn có link theo dõi thông minh">
                  <span className="material-symbols-outlined text-[16px] text-teal-600">track_changes</span>
                  Trạng thái:
                </span>
                <select
                  value={smartStatusFilter}
                  onChange={(e) => { setSmartStatusFilter(e.target.value); setCurrentPage(1); }}
                  className={`border rounded-xl px-3 py-1.5 text-xs font-bold focus:outline-none focus:border-primary cursor-pointer ${
                    smartStatusFilter === 'all' ? 'border-stone-200 bg-stone-50/70 text-stone-800' : 'border-teal-300 bg-teal-50 text-teal-800'
                  }`}
                >
                  {SMART_STATUS_OPTIONS.map(opt => {
                    if (opt.val === 'all') return <option key={opt.val} value={opt.val}>Tất cả đơn</option>;
                    const count = baseFilteredOrders.filter(o => matchesSmartStatus(o, opt.val)).length;
                    return <option key={opt.val} value={opt.val}>{opt.label} ({count})</option>;
                  })}
                </select>
              </div>
            </div>

            {/* Badge đếm kết quả */}
            <span className="text-xs text-stone-500 bg-stone-100 px-3 py-1 rounded-full font-bold">
              Hiển thị <strong className="text-stone-900">{filteredOrders.length}</strong> / {orders.length} đơn
            </span>
          </div>

          {/* Tầng 2: Các tab trạng thái & Nút lọc hỏa tốc */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1.5 flex-wrap">
              {[
                { val: 'all', label: 'Tất cả' },
                { val: 'pending', label: 'Chờ duyệt / Chờ thanh toán' },
                { val: 'completed', label: 'Hoàn thành' },
                { val: 'returned', label: 'Bị hoàn' },
                { val: 'cancelled', label: 'Đã huỷ' },
              ].map(st => {
                const isSelected = statusFilter === st.val;
                let count = 0;
                if (st.val === 'returned') count = baseFilteredOrders.filter(o => o.status === 'returned' || ['returning', 'returned', 'failed'].includes(o.delivery_status)).length;
                if (st.val === 'pending') count = baseFilteredOrders.filter(isAwaitingApprovalOrPayment).length;
                if (st.val === 'cancelled') count = baseFilteredOrders.filter(o => o.status === 'cancelled' || o.delivery_status === 'cancelled').length;

                return (
                  <button
                    key={st.val}
                    onClick={() => {
                      setStatusFilter(st.val);
                      setShippingFilter('all');
                      setCurrentPage(1);
                    }}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                      isSelected && shippingFilter !== 'express'
                        ? 'bg-primary text-white shadow-2xs'
                        : 'bg-stone-50 hover:bg-stone-100 text-stone-600 border border-stone-200/80'
                    }`}
                  >
                    <span>{st.label}</span>
                    {count > 0 && (
                      <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-extrabold ${
                        isSelected && shippingFilter !== 'express' ? 'bg-white/20 text-white' : 'bg-stone-200 text-stone-700'
                      }`}>
                        {count}
                      </span>
                    )}
                  </button>
                );
              })}

              <div className="h-5 w-[1px] bg-stone-200 mx-1 hidden sm:block"></div>

              {/* Nút lọc Đơn Hỏa Tốc (Chỉ lọc Hỏa tốc Website chưa được chấp nhận) */}
              <button
                type="button"
                onClick={() => {
                  setShippingFilter(prev => {
                    if (prev === 'express') return 'all';
                    setStatusFilter('all');
                    return 'express';
                  });
                  setCurrentPage(1);
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-black border transition-all flex items-center gap-1.5 cursor-pointer shadow-2xs ${
                  shippingFilter === 'express'
                    ? 'bg-gradient-to-r from-orange-500 to-amber-500 border-orange-500 text-white shadow-orange-300 ring-2 ring-orange-400/30'
                    : 'bg-orange-50 hover:bg-orange-100 border-orange-200 text-orange-800'
                }`}
                title="Lọc các đơn hỏa tốc Website chưa được chấp nhận (Chờ duyệt)"
              >
                <span className={`material-symbols-outlined text-[16px] ${shippingFilter === 'express' ? 'text-yellow-200 animate-bounce' : 'text-orange-600'}`}>
                  bolt
                </span>
                <span>Đơn Hỏa Tốc</span>
                {pendingExpressCount > 0 && (
                  <span className={`text-[10px] font-black px-1.5 py-0.2 rounded-full ${
                    shippingFilter === 'express' ? 'bg-white text-orange-600' : 'bg-orange-500 text-white animate-pulse'
                  }`}>
                    {pendingExpressCount} gấp
                  </span>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Bảng Danh Sách Đơn Hàng */}
        <div className="bg-white rounded-2xl shadow-2xs border border-stone-200/90 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-stone-50/80 border-b border-stone-200/80 text-[11px] font-bold text-stone-500 uppercase tracking-wider">
                  <th className="px-5 py-3.5">Mã đơn & Kênh</th>
                  <th className="px-5 py-3.5">Khách hàng</th>
                  <th className="px-5 py-3.5">Sản phẩm</th>
                  <th className="px-5 py-3.5 text-right">Tổng thanh toán</th>
                  <th className="px-5 py-3.5 text-center">Trạng thái</th>
                  <th className="px-5 py-3.5 text-center">Ngày đặt</th>
                  <th className="px-4 py-3.5 text-center">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {loading ? (
                  Array.from({ length: 5 }).map((_, i) => (
                    <tr key={i} className="animate-pulse">
                      {[...Array(7)].map((_, j) => (
                        <td key={j} className="px-5 py-4">
                          <div className="h-4 bg-stone-100 rounded-lg" />
                        </td>
                      ))}
                    </tr>
                  ))
                ) : orders.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-5 py-16 text-center text-stone-400">
                      <span className="material-symbols-outlined text-[48px] opacity-30 block mb-2">receipt_long</span>
                      <p className="text-sm font-semibold text-stone-600">Chưa có đơn hàng nào trong hệ thống</p>
                      <button 
                        onClick={() => setModal({ type: 'add' })} 
                        className="mt-3 text-xs font-bold text-primary hover:underline"
                      >
                        + Tạo đơn hàng đầu tiên
                      </button>
                    </td>
                  </tr>
                ) : filteredOrders.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-5 py-16 text-center text-stone-400">
                      <span className="material-symbols-outlined text-[48px] opacity-30 block mb-2">search_off</span>
                      <p className="text-sm font-semibold text-stone-600">Không tìm thấy đơn hàng nào phù hợp với bộ lọc</p>
                      <p className="text-xs text-stone-400 mt-1">Thử đổi từ khóa hoặc khoảng thời gian tìm kiếm</p>
                    </td>
                  </tr>
                ) : (
                  currentOrders.map(order => {
                    const isExpress = order.shippingMethod === 'express';
                    const isReturning = order.delivery_status === 'returning';
                    const isReturned = order.status === 'returned' || order.delivery_status === 'returned';
                    const isCancelled = order.status === 'cancelled' || order.delivery_status === 'cancelled';
                    const isMarketplaceOrder = ['shopee', 'tiktok'].includes(order.source);
                    const isManualTransfer = order.payment_method === 'transfer' && order.source !== 'website' && !isMarketplaceOrder;
                    const isRefundPending = order.payment_status === 'refund_pending'
                      || (isReturned && order.payment_status === 'paid');
                    const isTransferPaid = ['paid', 'refund_pending'].includes(order.payment_status)
                      || (isManualTransfer && !['failed', 'refunded'].includes(order.payment_status));
                    const settlement = marketplaceSettlement(order);
                    const displayedOrderAmount = settlement?.amount ?? Number(order.total_price || 0);

                    return (
                      <tr
                        key={order._id}
                        onClick={() => setModal({ type: order.custom_group ? 'cost' : 'edit', data: order })}
                        className={`transition-colors cursor-pointer group ${
                          isCancelled
                            ? 'bg-stone-50/80 opacity-[0.52] grayscale-[35%] hover:bg-stone-100/80 hover:opacity-75'
                            : isReturning
                            ? 'bg-orange-50/35 hover:bg-orange-50/70'
                            : isReturned
                            ? 'bg-amber-50/40 hover:bg-amber-50/80'
                            : isExpress
                            ? 'bg-orange-50/35 hover:bg-orange-100/50 border-l-4 border-l-orange-500'
                            : 'hover:bg-stone-50/80'
                        }`}
                      >
                        {/* 1. Mã đơn & Kênh bán */}
                        <td className="px-5 py-3.5 align-middle">
                          <div className="flex flex-col gap-1 items-start">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-mono text-[13px] font-bold text-stone-900 bg-stone-100/80 group-hover:bg-white px-2 py-0.5 rounded-md border border-stone-200 transition-colors">
                                #{order.orderId}
                              </span>
                              {isExpress && (
                                <span
                                  title="Đơn giao HỎA TỐC 4H - Ưu tiên đóng gói và gửi shipper ngay"
                                  className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md bg-gradient-to-r from-orange-500 to-amber-500 text-white text-[10px] font-black uppercase tracking-wider shadow-2xs shadow-orange-300 animate-pulse"
                                >
                                  <span className="material-symbols-outlined text-[12px] font-black">bolt</span>
                                  HỎA TỐC
                                </span>
                              )}
                              {order.is_seeding && (
                                <span className="inline-flex items-center gap-0.5 rounded-md border border-purple-200 bg-purple-50 px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-purple-700">
                                  <span className="material-symbols-outlined text-[12px]">campaign</span>
                                  Seeding
                                </span>
                              )}
                            </div>

                            <div className="flex items-center gap-1 flex-wrap">
                              {order.source && (
                                <span className={`inline-flex items-center justify-center gap-1 text-[10px] uppercase font-bold rounded px-1.5 py-0.2 ${{
                                  shopee: 'bg-[#ee4d2d]/10 text-[#ee4d2d] border border-[#ee4d2d]/20',
                                  tiktok: 'bg-black text-white border border-black/20',
                                  facebook: 'bg-[#1877f2]/10 text-[#1877f2] border border-[#1877f2]/20',
                                  instagram: 'bg-[#e1306c]/10 text-[#e1306c] border border-[#e1306c]/20',
                                  website: 'bg-blue-50 text-blue-700 border border-blue-200',
                                  pos: 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                }[order.source] || 'bg-stone-100 text-stone-600 border border-stone-200'}`}>
                                  {order.source}
                                </span>
                              )}

                              {order.pancake_order_id && (
                                <span title="Đồng bộ tự động từ Pancake" className="inline-flex items-center gap-0.5 text-[9.5px] uppercase font-bold rounded bg-purple-50 text-purple-700 border border-purple-200 px-1 py-0.2">
                                  Auto
                                </span>
                              )}
                            </div>
                          </div>
                        </td>

                        {/* 2. Khách hàng */}
                        <td className="px-5 py-3.5 align-middle">
                          <div className="min-w-0 max-w-[160px]">
                            <p className="text-[13px] font-bold text-stone-900 truncate">
                              {order.customer_name || (order.source === 'website' ? 'Khách Website' : `Khách sàn ${order.source || ''}`)}
                            </p>
                            {order.customer_phone ? (
                              <p className="text-[11px] text-stone-500 flex items-center gap-1 mt-0.5 font-mono">
                                <span className="material-symbols-outlined text-[13px] text-stone-400">call</span>
                                {order.customer_phone}
                              </p>
                            ) : (
                              <p className="text-[11px] text-stone-400 italic">Không có SĐT</p>
                            )}
                          </div>
                        </td>

                        {/* 3. Sản phẩm */}
                        <td className="px-5 py-3.5 align-middle">
                          <div className="space-y-1 min-w-[180px] max-w-[240px]">
                            {order.custom_group ? (
                              <div className="flex items-center gap-2">
                                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary-container text-primary">
                                  <span className="material-symbols-outlined text-[16px]">folder_special</span>
                                </div>
                                <div className="min-w-0">
                                  <p className="truncate text-[12.5px] font-bold text-stone-800">{order.custom_group}</p>
                                  <p className="text-[9px] font-bold uppercase tracking-wide text-primary">Đơn custom</p>
                                </div>
                              </div>
                            ) : !order.items || order.items.length === 0 ? (
                              <span className="text-xs italic text-stone-400">Không kèm sản phẩm</span>
                            ) : (
                              <>
                                {order.items.slice(0, 2).map((item, idx) => (
                                  <div key={idx} className="flex items-center gap-2">
                                    {item.product_image ? (
                                      <img 
                                        src={item.product_image} 
                                        alt={item.product_name} 
                                        className="w-7 h-7 rounded-lg object-cover border border-stone-200 shrink-0" 
                                      />
                                    ) : (
                                      <div className="w-7 h-7 rounded-lg bg-blue-50 text-primary flex items-center justify-center text-[10px] font-bold shrink-0">
                                        {item.product_name?.charAt(0) || 'N'}
                                      </div>
                                    )}
                                    <span className="text-[12.5px] text-stone-800 truncate">
                                      {item.product_name}
                                      {item.sku_label && <span className="text-stone-400 text-[11px]"> · {item.sku_label}</span>}
                                      <strong className="text-stone-900 font-mono"> ×{item.quantity}</strong>
                                    </span>
                                  </div>
                                ))}
                                {order.items.length > 2 && (
                                  <p className="text-[10.5px] font-semibold text-stone-400 pl-9">
                                    +{order.items.length - 2} sản phẩm khác
                                  </p>
                                )}
                              </>
                            )}
                          </div>
                        </td>

                        {/* 4. Tổng thanh toán */}
                        <td className="px-5 py-3.5 text-right align-middle">
                          <p className="font-mono font-black text-[14px] text-stone-900">
                            {formatPrice(displayedOrderAmount)}
                          </p>
                          <span className="text-[10px] font-bold text-stone-400 uppercase">
                            {['shopee', 'tiktok'].includes(order.source)
                              ? 'Thanh toán qua sàn'
                              : order.payment_method === 'cash' ? 'COD (Thu tiền)' : order.payment_method === 'transfer' ? 'Chuyển khoản' : 'Đã thanh toán'}
                          </span>
                          {settlement?.state === 'closed' && (
                            <span className="block mt-1 text-[9.5px] font-bold text-stone-500">Không tính vào chưa thanh toán</span>
                          )}
                          {order.payment_method === 'transfer' && !['shopee', 'tiktok'].includes(order.source) && (
                            <span className={`block mt-1 text-[10px] font-bold uppercase ${
                              order.payment_status === 'refunded'
                                ? 'text-stone-500'
                                : isRefundPending
                                  ? 'text-orange-600'
                                : isTransferPaid
                                  ? 'text-emerald-600'
                                  : 'text-amber-600'
                            }`}>
                              {order.payment_status === 'refunded'
                                ? '↩ Đã hoàn tiền'
                                : isRefundPending
                                  ? '↩ Chờ hoàn tiền'
                                : isTransferPaid
                                  ? '✓ Đã nhận tiền'
                                  : isReturned
                                    ? 'Không phát sinh thanh toán'
                                    : 'Chờ SePay xác nhận'}
                            </span>
                          )}
                          {order.payment_method === 'transfer' && !['shopee', 'tiktok'].includes(order.source) && order.payment_status === 'refunded' && order.refund_transaction_id && (
                            <span className="block mt-0.5 text-[9.5px] font-mono text-stone-400 truncate" title={order.refund_transaction_id}>
                              Mã hoàn: {order.refund_transaction_id}
                            </span>
                          )}
                        </td>

                        {/* 5. Trạng thái */}
                        <td className="px-5 py-3.5 text-center align-middle">
                          <div className="flex flex-col gap-1 items-center justify-center">
                            {isCancelled ? (
                              <span className="inline-flex items-center gap-1 text-[10.5px] uppercase font-bold px-2 py-0.5 rounded-full bg-stone-100 text-stone-600 border border-stone-200">
                                <span className="material-symbols-outlined text-[12px]">block</span>
                                Đã huỷ
                              </span>
                            ) : settlement?.state === 'settled' ? (
                              <span className="inline-flex items-center gap-1 text-[10.5px] uppercase font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                                <span className="material-symbols-outlined text-[13px]">check_circle</span>
                                {settlement.amount < 0 ? 'Đã đối soát · Trừ số dư' : 'Shopee đã thanh toán'}
                              </span>
                            ) : isReturning ? (
                              <span className="inline-flex items-center gap-1 text-[10.5px] uppercase font-bold px-2 py-0.5 rounded-full bg-orange-50 text-orange-800 border border-orange-300">
                                <span className="material-symbols-outlined text-[13px]">assignment_return</span>
                                Đang hoàn về
                              </span>
                            ) : isReturned ? (
                              <span className="inline-flex items-center gap-1 text-[10.5px] uppercase font-bold px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-300">
                                <span className="material-symbols-outlined text-[13px]">assignment_return</span>
                                Hoàn hàng
                              </span>
                            ) : settlement?.state === 'pending' ? (
                              <>
                                <span className="inline-flex items-center gap-1 text-[10.5px] uppercase font-bold px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-300">
                                  <span className="material-symbols-outlined text-[13px]">payments</span>
                                  {settlement.amount < 0 ? 'Chờ đối soát' : 'Chờ thanh toán'}
                                </span>
                                <button
                                  type="button"
                                  disabled={settlingOrderId === order._id}
                                  onClick={(event) => {
                                    event.stopPropagation();
                                    handleMarketplaceSettlement(order, settlement.amount);
                                  }}
                                  className="text-[9.5px] font-bold text-emerald-700 underline decoration-emerald-300 underline-offset-2 hover:text-emerald-900 disabled:cursor-wait disabled:opacity-50"
                                >
                                  {settlingOrderId === order._id ? 'Đang ghi nhận...' : settlement.amount < 0 ? 'Xác nhận đã đối soát' : 'Shopee đã thanh toán'}
                                </button>
                              </>
                            ) : ((order.source === 'website' || order.tracking_enabled) && !isReturned && order.status !== 'cancelled' ? (
                              <>
                                {(!order.delivery_status || order.delivery_status === 'pending') && (
                                  <span className="inline-flex items-center gap-1 text-[10.5px] uppercase font-bold px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-300">
                                    <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse"></span>
                                    Chờ xác nhận
                                  </span>
                                )}
                                {order.delivery_status === 'confirmed' && (
                                  <span className="inline-flex items-center gap-1 text-[10.5px] uppercase font-bold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
                                    <span className="material-symbols-outlined text-[13px]">inventory_2</span>
                                    Đã chấp nhận
                                  </span>
                                )}
                                {order.delivery_status === 'shipping' && (
                                  <span className="inline-flex items-center gap-1 text-[10.5px] uppercase font-bold px-2 py-0.5 rounded-full bg-violet-50 text-violet-800 border border-violet-300">
                                    <span className="material-symbols-outlined text-[13px]">local_shipping</span>
                                    Đang giao hàng
                                  </span>
                                )}
                                {order.delivery_status === 'delivered' && (
                                  <span className="inline-flex items-center gap-1 text-[10.5px] uppercase font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                                    <span className="material-symbols-outlined text-[13px]">check_circle</span>
                                    Giao thành công
                                  </span>
                                )}
                                {order.delivery_status === 'failed' && (
                                  <span className="inline-flex items-center gap-1 text-[10.5px] uppercase font-bold px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200">
                                    <span className="material-symbols-outlined text-[13px]">cancel</span>
                                    Giao thất bại
                                  </span>
                                )}
                                {order.delivery_status === 'returning' && (
                                  <span className="inline-flex items-center gap-1 text-[10.5px] uppercase font-bold px-2 py-0.5 rounded-full bg-orange-50 text-orange-800 border border-orange-300">
                                    <span className="material-symbols-outlined text-[13px]">local_shipping</span>
                                    Đang hoàn hàng
                                  </span>
                                )}
                                {order.delivery_status === 'returned' && (
                                  <span className="inline-flex items-center gap-1 text-[10.5px] uppercase font-bold px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-300">
                                    <span className="material-symbols-outlined text-[13px]">assignment_return</span>
                                    Đã hoàn hàng
                                  </span>
                                )}
                                {order.delivery_status === 'cancelled' && (
                                  <span className="inline-flex items-center gap-1 text-[10.5px] uppercase font-bold px-2 py-0.5 rounded-full bg-stone-100 text-stone-600 border border-stone-200">
                                    <span className="material-symbols-outlined text-[13px]">block</span>
                                    Đã huỷ
                                  </span>
                                )}
                              </>
                            ) : (
                              <>
                                {order.status === 'cancelled' && (
                                  <span className="inline-flex items-center gap-1 text-[10.5px] uppercase font-bold px-2 py-0.5 rounded-full bg-stone-100 text-stone-600 border border-stone-200">
                                    <span className="material-symbols-outlined text-[12px]">block</span>
                                    Đã huỷ
                                  </span>
                                )}
                                {order.status === 'returned' && (
                                  <span className="inline-flex items-center gap-1 text-[10.5px] uppercase font-bold px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-300">
                                    <span className="material-symbols-outlined text-[12px]">assignment_return</span>
                                    Hoàn hàng
                                  </span>
                                )}
                                {order.status === 'pending' && (
                                  <>
                                    <span className="inline-flex items-center gap-1 text-[10.5px] uppercase font-bold px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-300">
                                      <span className="material-symbols-outlined text-[12px]">payments</span>
                                      Chờ thanh toán
                                    </span>
                                    {order.source === 'shopee' && (
                                      <button
                                        type="button"
                                        disabled={settlingOrderId === order._id}
                                        onClick={(event) => {
                                          event.stopPropagation();
                                          handleMarketplaceSettlement(order, displayedOrderAmount);
                                        }}
                                        className="text-[9.5px] font-bold text-emerald-700 underline decoration-emerald-300 underline-offset-2 hover:text-emerald-900 disabled:cursor-wait disabled:opacity-50"
                                      >
                                        {settlingOrderId === order._id ? 'Đang ghi nhận...' : 'Shopee đã thanh toán'}
                                      </button>
                                    )}
                                  </>
                                )}
                                {order.status === 'completed' && (
                                  <span className="inline-flex items-center gap-1 text-[10.5px] uppercase font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                                    <span className="material-symbols-outlined text-[12px]">check_circle</span>
                                    Đã thu tiền
                                  </span>
                                )}
                                {order.source === 'pos' && (
                                  <span className="text-[10px] text-stone-500 font-bold">
                                    {order.pos_mode === 'online' ? 'POS Online' : 'POS Tại quầy'}
                                  </span>
                                )}
                              </>
                            ))}
                            {isReturned && (
                              <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[9.5px] font-bold uppercase ${
                                order.payment_status === 'refunded'
                                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                  : isRefundPending
                                    ? 'border-orange-200 bg-orange-50 text-orange-700'
                                    : 'border-stone-200 bg-stone-50 text-stone-500'
                              }`}>
                                <span className="material-symbols-outlined text-[12px]">
                                  {order.payment_status === 'refunded' ? 'price_check' : isRefundPending ? 'currency_exchange' : 'money_off'}
                                </span>
                                {order.payment_status === 'refunded' ? 'Đã hoàn tiền' : isRefundPending ? 'Chờ hoàn tiền' : 'Chưa thu tiền'}
                              </span>
                            )}
                          </div>
                        </td>

                        {/* 6. Ngày đặt */}
                        <td className="px-5 py-3.5 text-center align-middle">
                          <p className="text-[12.5px] font-semibold text-stone-800 font-mono">
                            {formatDate(order.ordered_at).split(' ')[0]}
                          </p>
                          <p className="text-[10.5px] text-stone-400 font-mono">
                            {formatDate(order.ordered_at).split(' ')[1] || ''}
                          </p>
                        </td>

                        {/* 7. Thao tác */}
                        <td className="px-4 py-3.5 text-center align-middle">
                          <div className="flex items-center justify-center gap-1.5">
                            {order.payment_method === 'transfer' && !isMarketplaceOrder && isTransferPaid && (isCancelled || isReturned) && order.payment_status !== 'refunded' && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setModal({ type: 'refund', data: order });
                                }}
                                className="h-8 px-2 rounded-xl bg-emerald-50 hover:bg-emerald-600 hover:text-white text-emerald-700 border border-emerald-200 flex items-center justify-center gap-1 transition-all shadow-2xs cursor-pointer"
                                title="Xác nhận đã chuyển hoàn tiền cho khách"
                              >
                                <span className="material-symbols-outlined text-[16px]">currency_exchange</span>
                                <span className="text-[10px] font-bold">Hoàn tiền</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setModal({ type: 'cost', data: order });
                              }}
                              className="w-8 h-8 rounded-xl bg-rose-50 hover:bg-rose-600 hover:text-white text-rose-700 border border-rose-200 flex items-center justify-center transition-all shadow-2xs cursor-pointer"
                              title="Xem chi phí bị trừ của đơn hàng"
                            >
                              <span className="material-symbols-outlined text-[18px]">request_quote</span>
                            </button>
                            {isCancelled ? (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setModal({ type: 'delete', data: order });
                                }}
                                className="w-8 h-8 rounded-xl bg-red-50 hover:bg-red-600 hover:text-white text-red-600 border border-red-200 flex items-center justify-center transition-all shadow-2xs cursor-pointer"
                                title="Xóa đơn hàng đã huỷ"
                              >
                                <span className="material-symbols-outlined text-[18px]">delete</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={Boolean(order.custom_group)}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (!order.custom_group) setModal({ type: 'edit', data: order });
                                }}
                                className="w-8 h-8 rounded-xl bg-stone-100 hover:bg-primary hover:text-white text-stone-600 flex items-center justify-center transition-all shadow-2xs cursor-pointer disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-stone-100 disabled:hover:text-stone-600"
                                title={order.custom_group ? 'Đơn custom đã được chốt' : 'Xem và chỉnh sửa đơn hàng'}
                              >
                                <span className="material-symbols-outlined text-[18px]">{order.custom_group ? 'lock' : 'edit_note'}</span>
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Phân trang (Pagination) */}
          {!loading && orders.length > 0 && (
            <div className="px-5 py-3.5 border-t border-stone-100 flex flex-col sm:flex-row gap-3 justify-between items-center bg-stone-50/50">
              <p className="text-stone-500 text-xs">
                Hiển thị <strong className="text-stone-800">{currentOrders.length}</strong> trên tổng số <strong className="text-stone-800">{filteredOrders.length}</strong> đơn hàng
              </p>
              {totalPages > 1 && (
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                    disabled={currentPage === 1}
                    className="w-8 h-8 rounded-lg border border-stone-200 bg-white hover:bg-stone-100 disabled:opacity-40 text-stone-600 flex items-center justify-center transition-colors cursor-pointer shadow-2xs"
                  >
                    <span className="material-symbols-outlined text-[18px]">chevron_left</span>
                  </button>
                  <span className="text-xs font-bold text-stone-700 px-2">
                    Trang {currentPage} / {totalPages}
                  </span>
                  <button
                    onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                    disabled={currentPage === totalPages}
                    className="w-8 h-8 rounded-lg border border-stone-200 bg-white hover:bg-stone-100 disabled:opacity-40 text-stone-600 flex items-center justify-center transition-colors cursor-pointer shadow-2xs"
                  >
                    <span className="material-symbols-outlined text-[18px]">chevron_right</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </Layout>
  );
}
