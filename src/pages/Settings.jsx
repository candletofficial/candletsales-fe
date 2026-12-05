import React, { useState, useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import Layout from '../components/Layout';
import { shippingConfigService } from '../services/shippingConfigService';
import { materialService } from '../services/materialService';
import systemConfigService from '../services/systemConfigService';
import { fundService } from '../services/fundService';
import { adCostService } from '../services/adCostService';
import { aiService } from '../services/aiService';
import AddressSelector from '../components/shop/AddressSelector';
import { locationService } from '../services/locationService';
import { useWebsiteTheme } from '../hooks/useWebsiteTheme';
import { THEME_PRESETS } from '../theme/themePresets';
import { SHIPPING_CARRIERS, getCarrierFromFundAccount, getFundAccountLabel } from '../utils/shippingCarriers';
import { materialSelectOption } from '../utils/materialAppearance';

const AD_PLATFORM_LABELS = {
  facebook: 'Facebook',
  instagram: 'Instagram',
  tiktok: 'TikTok',
  shopee: 'Shopee',
  other: 'Khác',
  website: 'Website',
};

const SearchableSelect = ({ value, options, onChange, placeholder = "-- Chọn --" }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState('');
  const selectRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (selectRef.current && !selectRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const filteredOptions = options.filter(opt => 
    opt.label.toLowerCase().includes(search.toLowerCase())
  );

  const selectedOption = options.find(opt => opt.value === value);

  return (
    <div className="relative w-full" ref={selectRef}>
      <div 
        onClick={() => setIsOpen(!isOpen)}
        className="w-full border border-stone-200 rounded-lg px-3 py-2 text-[13px] bg-white cursor-pointer flex justify-between items-center hover:border-primary/60 transition-colors shadow-2xs"
      >
        <span className="flex min-w-0 items-center gap-1.5 pr-2">
          <span style={selectedOption?.toneColor ? { color: selectedOption.toneColor } : undefined} className={selectedOption ? "truncate font-medium text-stone-900" : "truncate text-stone-400"}>
            {selectedOption ? selectedOption.label : placeholder}
          </span>
          {selectedOption?.badge && <span className="shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-bold text-slate-700 ring-1 ring-inset ring-slate-400/50">{selectedOption.badge}</span>}
        </span>
        <span className="material-symbols-outlined text-[18px] text-stone-400 flex-shrink-0">
          expand_more
        </span>
      </div>

      {isOpen && (
        <div className="absolute z-30 w-full mt-1 bg-white border border-stone-200 rounded-xl shadow-xl max-h-[250px] flex flex-col overflow-hidden animate-[fadeIn_0.15s_ease-out]">
          <div className="p-2 border-b border-stone-100 sticky top-0 bg-white">
            <input
              type="text"
              autoFocus
              className="w-full px-3 py-1.5 text-[13px] border border-stone-200 rounded-lg focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"
              placeholder="Tìm kiếm nguyên vật liệu..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div className="overflow-y-auto flex-1 p-1">
            {filteredOptions.length === 0 ? (
              <div className="px-3 py-4 text-[13px] text-stone-400 text-center">
                Không tìm thấy nguyên vật liệu phù hợp
              </div>
            ) : (
              filteredOptions.map((opt) => (
                <div
                  key={opt.value}
                  style={opt.toneColor ? { color: opt.toneColor } : undefined}
                  className={`flex items-center gap-1.5 px-3 py-2 text-[13px] cursor-pointer rounded-lg hover:bg-primary-container/30 transition-colors ${opt.value === value ? 'bg-primary-container/60 font-bold text-primary' : 'text-stone-700'}`}
                  onClick={() => {
                    onChange(opt.value);
                    setIsOpen(false);
                    setSearch('');
                  }}
                >
                  <span className="min-w-0 flex-1 truncate">{opt.label}</span>
                  {opt.badge && <span className="shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-bold text-slate-700 ring-1 ring-inset ring-slate-400/50">{opt.badge}</span>}
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};

const GPT_MODEL_OPTIONS = [
  { value: 'gpt-5.4', label: 'GPT-5.4 — Model mới & tốt nhất (Khuyên dùng)' },
  { value: 'gpt-5.4-pro', label: 'GPT-5.4 Pro — Phân tích chiến lược chuyên sâu cao cấp' },
  { value: 'gpt-5.4-mini', label: 'GPT-5.4 Mini — Phản hồi siêu tốc, tiết kiệm chi phí' },
  { value: 'gpt-4.1', label: 'GPT-4.1 — Ổn định, tương thích mọi cấp tài khoản' },
  { value: 'o3', label: 'OpenAI o3 — Chuyên suy luận logic & số liệu phức tạp' },
  { value: 'gpt-4o', label: 'GPT-4o — Đa năng tiêu chuẩn' },
];

export default function Settings() {
  const [searchParams] = useSearchParams();
  const [activeTab, setActiveTab] = useState(() => searchParams.get('tab') || 'appearance');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState({ standard: false, express: false });
  const [materialsList, setMaterialsList] = useState([]);
  const [toast, setToast] = useState(null);
  const { config: themeConfig, applyPreset, setHalloweenEnabled, setChristmasEnabled, savingTheme } = useWebsiteTheme();
  const [themePreset, setThemePreset] = useState(themeConfig.adminPreset);
  const [themeScope, setThemeScope] = useState('admin');

  // Automation
  const [autoConfirmImport, setAutoConfirmImport] = useState(false);
  const [savingAutoConfirm, setSavingAutoConfirm] = useState(false);

  // Return Costs
  const defaultPlatforms = ['shopee', 'tiktok', 'facebook', 'instagram', 'website', 'khác'];
  const [returnCosts, setReturnCosts] = useState(
    defaultPlatforms.reduce((acc, p) => ({ ...acc, [p]: 0 }), {})
  );
  const [savingReturnCost, setSavingReturnCost] = useState(false);

  // Finance & Fund Sync
  const [fundSummary, setFundSummary] = useState(null);
  const [syncValues, setSyncValues] = useState({});
  const [syncingTarget, setSyncingTarget] = useState(null);
  const [financeSubTab, setFinanceSubTab] = useState('funds'); // 'funds' | 'returns'

  // Ad Costs
  const [adBalances, setAdBalances] = useState([]);
  const [adSyncValues, setAdSyncValues] = useState({});
  const [syncingAdTarget, setSyncingAdTarget] = useState(null);
  const [carrierCodAccounts, setCarrierCodAccounts] = useState(['spx']);
  const [savingCarrierAccounts, setSavingCarrierAccounts] = useState(false);

  // Website Settings
  const [expressShippingFee, setExpressShippingFee] = useState(30000);
  const [standardShippingThreshold, setStandardShippingThreshold] = useState(100000);
  const [standardShippingFeeBelow, setStandardShippingFeeBelow] = useState(16000);
  const [savingWebsiteSettings, setSavingWebsiteSettings] = useState(false);
  const [bankTransferInfo, setBankTransferInfo] = useState({
    bankId: '', accountNo: '', accountName: '', bankName: ''
  });

  // Shop Address & Express Distance Settings
  const [shopAddress, setShopAddress] = useState('Số 123 Đường Cầu Giấy, Phường Dịch Vọng, Quận Cầu Giấy, Thành phố Hà Nội');
  const [shopCoordinates, setShopCoordinates] = useState({ lat: 21.0298, lng: 105.7913 });
  const [expressMaxDistance, setExpressMaxDistance] = useState(20);
  const [expressBaseFee, setExpressBaseFee] = useState(15000);
  const [expressPerKmFee, setExpressPerKmFee] = useState(5000);
  const [geocodingShop, setGeocodingShop] = useState(false);

  // Goong Maps API Key Settings
  const [goongApiKey, setGoongApiKey] = useState('');
  const [testingGoongKey, setTestingGoongKey] = useState(false);
  const [goongKeyStatus, setGoongKeyStatus] = useState(null);
  const [showGoongKey, setShowGoongKey] = useState(false);

  // AI Business Analyst (OpenAI GPT / Gemini Fallback) Settings
  const [openaiApiKey, setOpenaiApiKey] = useState('');
  const [openaiModel, setOpenaiModel] = useState('gpt-5.4');
  const [showOpenaiKey, setShowOpenaiKey] = useState(false);
  const [savingAiConfig, setSavingAiConfig] = useState(false);
  const [testingAiConfig, setTestingAiConfig] = useState(false);
  const [aiTestStatus, setAiTestStatus] = useState(null);
  const [aiActiveInfo, setAiActiveInfo] = useState({
    activeProvider: 'gemini',
    activeModel: 'gemini-2.5-flash',
    hasOpenaiKey: false,
    hasGeminiFallback: true,
  });

  // Pancake Open API reconciliation
  const [pancakeApiKey, setPancakeApiKey] = useState('');
  const [showPancakeKey, setShowPancakeKey] = useState(false);
  const [pancakeConfig, setPancakeConfig] = useState({
    configured: false, hasApiKey: false, shopId: '', shopName: '', intervalMinutes: 10, source: 'none',
  });
  const [savingPancakeConfig, setSavingPancakeConfig] = useState(false);
  const [testingPancakeConfig, setTestingPancakeConfig] = useState(false);
  const [pancakeTestStatus, setPancakeTestStatus] = useState(null);

  // Packaging Configs
  const [configs, setConfigs] = useState({
    standard: [],
    express: []
  });

  const showToast = (message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3000);
  };

  const fetchData = async () => {
    setLoading(true);
    try {
      const [resMaterials, resConfigs, resAutoConfirm, resReturnCost, resFund, resAd,
             resExpressFee, resStandardThreshold, resStandardFeeBelow,
             resShopAddress, resShopCoords, resMaxDist, resBaseFee, resPerKmFee, resGoongKey, resBankTransferInfo, resCarrierCodAccounts, resAiConfig, resPancakeConfig] = await Promise.all([
        materialService.getMaterials(),
        shippingConfigService.getAllConfigs(),
        systemConfigService.getConfig('auto_confirm_out_of_stock_imports'),
        systemConfigService.getConfig('return_cost_per_platform'),
        fundService.getSummary(),
        adCostService.getBalances(),
        systemConfigService.getConfig('express_shipping_fee'),
        systemConfigService.getConfig('standard_shipping_threshold'),
        systemConfigService.getConfig('standard_shipping_fee_below'),
        systemConfigService.getConfig('shop_address'),
        systemConfigService.getConfig('shop_coordinates'),
        systemConfigService.getConfig('express_max_distance'),
        systemConfigService.getConfig('express_base_fee'),
        systemConfigService.getConfig('express_per_km_fee'),
        systemConfigService.getConfig('goong_api_key'),
        systemConfigService.getConfig('bank_transfer_info'),
        systemConfigService.getConfig('carrier_cod_accounts'),
        aiService.getConfig().catch(() => null),
        fundService.getPancakeConfig().catch(() => null),
      ]);

      if (resMaterials.data.success) {
        setMaterialsList(resMaterials.data.data);
      }

      // Goong Maps API Key
      if (resGoongKey?.data?.value && typeof resGoongKey.data.value === 'string') {
        setGoongApiKey(resGoongKey.data.value);
        locationService.setGoongApiKey(resGoongKey.data.value);
      }

      // Website settings
      if (resExpressFee?.data?.value !== undefined && resExpressFee?.data?.value !== false) {
        setExpressShippingFee(Number(resExpressFee.data.value));
      }
      if (resStandardThreshold?.data?.value !== undefined && resStandardThreshold?.data?.value !== false) {
        setStandardShippingThreshold(Number(resStandardThreshold.data.value));
      }
      if (resStandardFeeBelow?.data?.value !== undefined && resStandardFeeBelow?.data?.value !== false) {
        setStandardShippingFeeBelow(Number(resStandardFeeBelow.data.value));
      }

      // Shop Address & Express Rules
      if (resShopAddress?.data?.value) {
        setShopAddress(resShopAddress.data.value);
      }
      if (resShopCoords?.data?.value) {
        try {
          const parsed = typeof resShopCoords.data.value === 'string' ? JSON.parse(resShopCoords.data.value) : resShopCoords.data.value;
          if (parsed && parsed.lat && parsed.lng) setShopCoordinates(parsed);
        } catch (e) {}
      }
      if (resMaxDist?.data?.value !== undefined && resMaxDist?.data?.value !== false) {
        setExpressMaxDistance(Number(resMaxDist.data.value));
      }
      if (resBaseFee?.data?.value !== undefined && resBaseFee?.data?.value !== false) {
        setExpressBaseFee(Number(resBaseFee.data.value));
      }
      if (resPerKmFee?.data?.value !== undefined && resPerKmFee?.data?.value !== false) {
        setExpressPerKmFee(Number(resPerKmFee.data.value));
      }
      if (resBankTransferInfo?.data?.value) {
        try {
          const saved = typeof resBankTransferInfo.data.value === 'string'
            ? JSON.parse(resBankTransferInfo.data.value)
            : resBankTransferInfo.data.value;
          if (saved && typeof saved === 'object') {
            setBankTransferInfo((current) => ({ ...current, ...saved }));
          }
        } catch (e) {}
      }
      if (Array.isArray(resCarrierCodAccounts?.data?.value)) {
        setCarrierCodAccounts(resCarrierCodAccounts.data.value);
      }

      if (resConfigs.data.success) {
        const newConfigs = { standard: [], express: [] };
        resConfigs.data.data.forEach(cfg => {
          if (newConfigs[cfg.method] !== undefined) {
            newConfigs[cfg.method] = cfg.materials.map(m => ({
              material_id: m.material_id._id || m.material_id,
              quantity: m.quantity
            }));
          }
        });
        setConfigs(newConfigs);
      }
      
      if (resAutoConfirm && resAutoConfirm.success) {
        setAutoConfirmImport(resAutoConfirm.data.value || false);
      }

      if (resReturnCost && resReturnCost.success && resReturnCost.data.value) {
        try {
          const parsed = JSON.parse(resReturnCost.data.value);
          setReturnCosts(prev => ({ ...prev, ...parsed }));
        } catch (e) { 
          console.error('Lỗi parse return_cost_per_platform'); 
        }
      }

      if (resFund && resFund.data.success) {
        setFundSummary(resFund.data.data);
        const initSync = { total_fund: resFund.data.data.totalFundBalance };
        resFund.data.data.platformBalances.forEach(p => {
          initSync[p.platform] = p.availableBalance;
        });
        setSyncValues(initSync);
      }

      if (resAd && resAd.data.success) {
        setAdBalances(resAd.data.data);
        const initialAdSync = {};
        resAd.data.data.forEach(p => initialAdSync[p.platform] = p.balance);
        setAdSyncValues(initialAdSync);
      }

      if (resAiConfig?.data?.success && resAiConfig.data.data) {
        const aiData = resAiConfig.data.data;
        setOpenaiApiKey(aiData.openaiApiKey || '');
        setOpenaiModel(aiData.openaiModel || 'gpt-5.4');
        setAiActiveInfo({
          activeProvider: aiData.activeProvider || 'gemini',
          activeModel: aiData.activeModel || 'gemini-2.5-flash',
          hasOpenaiKey: Boolean(aiData.hasOpenaiKey),
          hasGeminiFallback: Boolean(aiData.hasGeminiFallback),
        });
      }
      if (resPancakeConfig?.data?.success && resPancakeConfig.data.data) {
        const value = resPancakeConfig.data.data;
        setPancakeConfig(value);
      }
    } catch (err) {
      console.error(err);
      showToast('Lỗi khi tải dữ liệu cài đặt', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  useEffect(() => {
    const requestedTab = searchParams.get('tab');
    if (requestedTab && ['appearance', 'website', 'packaging', 'finance', 'automation'].includes(requestedTab)) {
      setActiveTab(requestedTab);
    }
  }, [searchParams]);

  const handleSaveAiConfig = async (customKey = openaiApiKey, customModel = openaiModel) => {
    setSavingAiConfig(true);
    setAiTestStatus(null);
    try {
      const res = await aiService.updateConfig({
        openaiApiKey: String(customKey || '').trim(),
        openaiModel: customModel || 'gpt-5.4',
      });
      const aiData = res.data?.data;
      if (aiData) {
        setOpenaiApiKey(aiData.openaiApiKey || '');
        setOpenaiModel(aiData.openaiModel || 'gpt-5.4');
        const nextInfo = {
          activeProvider: aiData.activeProvider || 'gemini',
          activeModel: aiData.activeModel || 'gemini-2.5-flash',
          hasOpenaiKey: Boolean(aiData.hasOpenaiKey),
          hasGeminiFallback: Boolean(aiData.hasGeminiFallback),
        };
        setAiActiveInfo(nextInfo);
        window.dispatchEvent(new CustomEvent('candlet:ai-config-updated', { detail: nextInfo }));
      }
      showToast(res.data?.message || 'Đã lưu cấu hình AI Business Analyst');
    } catch (err) {
      console.error(err);
      showToast(err.response?.data?.message || 'Lỗi khi lưu cấu hình AI', 'error');
    } finally {
      setSavingAiConfig(false);
    }
  };

  const applyPancakeConfigResponse = (data) => {
    if (!data) return;
    setPancakeConfig(data);
    setPancakeApiKey('');
  };

  const handleTestPancakeConfig = async () => {
    if (!pancakeConfig.shopId.trim()) {
      showToast('Vui lòng nhập Shop ID Pancake', 'error');
      return;
    }
    if (!pancakeApiKey.trim() && !pancakeConfig.hasApiKey) {
      showToast('Vui lòng nhập API key Pancake', 'error');
      return;
    }
    setTestingPancakeConfig(true);
    setPancakeTestStatus(null);
    try {
      const res = await fundService.testPancakeConfig({
        apiKey: pancakeApiKey.trim() || undefined,
        shopId: pancakeConfig.shopId.trim(),
      });
      const message = res.data?.message || 'Kết nối Pancake thành công';
      setPancakeTestStatus({ success: true, message });
      showToast(message);
    } catch (error) {
      const message = error.response?.data?.message || 'Không thể kết nối Pancake';
      setPancakeTestStatus({ success: false, message });
      showToast(message, 'error');
    } finally {
      setTestingPancakeConfig(false);
    }
  };

  const handleSavePancakeConfig = async () => {
    if (!pancakeConfig.shopId.trim() || (!pancakeApiKey.trim() && !pancakeConfig.hasApiKey)) {
      showToast('Vui lòng nhập đầy đủ API key và Shop ID Pancake', 'error');
      return;
    }
    setSavingPancakeConfig(true);
    setPancakeTestStatus(null);
    try {
      const res = await fundService.updatePancakeConfig({
        apiKey: pancakeApiKey.trim() || undefined,
        shopId: pancakeConfig.shopId.trim(),
        intervalMinutes: Number(pancakeConfig.intervalMinutes) || 10,
      });
      applyPancakeConfigResponse(res.data?.data);
      setPancakeTestStatus({ success: true, message: res.data?.message || 'Đã lưu cấu hình Pancake' });
      showToast(res.data?.message || 'Đã lưu cấu hình Pancake');
    } catch (error) {
      const message = error.response?.data?.message || 'Không thể lưu cấu hình Pancake';
      setPancakeTestStatus({ success: false, message });
      showToast(message, 'error');
    } finally {
      setSavingPancakeConfig(false);
    }
  };

  const handleDeletePancakeConfig = async () => {
    setSavingPancakeConfig(true);
    try {
      const res = await fundService.deletePancakeConfig();
      applyPancakeConfigResponse(res.data?.data);
      setPancakeTestStatus(null);
      showToast(res.data?.message || 'Đã xóa cấu hình Pancake');
    } catch (error) {
      showToast(error.response?.data?.message || 'Không thể xóa cấu hình Pancake', 'error');
    } finally {
      setSavingPancakeConfig(false);
    }
  };

  const handleTestAiConfig = async () => {
    if (!openaiApiKey.trim()) {
      showToast('Vui lòng nhập OpenAI API Key trước khi kiểm tra', 'error');
      return;
    }
    setTestingAiConfig(true);
    setAiTestStatus(null);
    try {
      const res = await aiService.testConfig({
        openaiApiKey: openaiApiKey.trim(),
        openaiModel,
      });
      const msg = res.data?.message || 'Kết nối OpenAI GPT thành công!';
      setAiTestStatus({ success: true, message: msg, reply: res.data?.data?.reply });
      showToast(msg);
    } catch (err) {
      const msg = err.response?.data?.message || err.message || 'Không thể kết nối OpenAI API';
      setAiTestStatus({ success: false, message: msg });
      showToast(msg, 'error');
    } finally {
      setTestingAiConfig(false);
    }
  };

  useEffect(() => {
    setThemePreset(themeScope === 'shop' ? themeConfig.shopPreset : themeConfig.adminPreset);
  }, [themeConfig, themeScope]);

  const handleApplyTheme = async () => {
    try {
      await applyPreset(themePreset, themeScope);
      const scopeLabel = themeScope === 'admin' ? 'trang Admin' : 'trang Shop';
      showToast(`Đã áp dụng tông màu cho ${scopeLabel}`);
    } catch (error) {
      console.error(error);
      showToast('Không thể lưu tông màu. Vui lòng thử lại.', 'error');
    }
  };

  const handleToggleHalloween = async () => {
    const nextEnabled = !themeConfig.halloweenEnabled;
    try {
      await setHalloweenEnabled(nextEnabled);
      showToast(nextEnabled ? 'Đã bật chủ đề Halloween cho trang Shop' : 'Đã tắt chủ đề Halloween');
    } catch (error) {
      console.error(error);
      showToast('Không thể cập nhật chủ đề Halloween. Vui lòng thử lại.', 'error');
    }
  };

  const handleToggleChristmas = async () => {
    const nextEnabled = !themeConfig.christmasEnabled;
    try {
      await setChristmasEnabled(nextEnabled);
      showToast(nextEnabled ? 'Đã bật chủ đề Giáng sinh cho trang Shop' : 'Đã tắt chủ đề Giáng sinh');
    } catch (error) {
      console.error(error);
      showToast('Không thể cập nhật chủ đề Giáng sinh. Vui lòng thử lại.', 'error');
    }
  };

  const handleAddMaterial = (method) => {
    setConfigs(prev => ({
      ...prev,
      [method]: [...prev[method], { material_id: '', quantity: 1 }]
    }));
  };

  const handleRemoveMaterial = (method, index) => {
    setConfigs(prev => {
      const updated = [...prev[method]];
      updated.splice(index, 1);
      return { ...prev, [method]: updated };
    });
  };

  const handleChangeMaterial = (method, index, field, value) => {
    setConfigs(prev => {
      const updated = [...prev[method]];
      updated[index][field] = value;
      return { ...prev, [method]: updated };
    });
  };

  const handleSave = async (method) => {
    const methodData = configs[method];
    if (methodData.some(m => !m.material_id || m.quantity <= 0)) {
      showToast('Vui lòng chọn nguyên vật liệu và nhập số lượng lớn hơn 0', 'error');
      return;
    }

    setSaving(prev => ({ ...prev, [method]: true }));
    try {
      await shippingConfigService.updateConfig(method, { materials: methodData });
      showToast(`Đã lưu cấu hình đóng gói cho vận chuyển ${method === 'express' ? 'Hỏa tốc' : 'Thường'}`);
      fetchData();
    } catch (err) {
      console.error(err);
      showToast('Lỗi khi lưu cấu hình', 'error');
    } finally {
      setSaving(prev => ({ ...prev, [method]: false }));
    }
  };

  const handleToggleAutoConfirm = async () => {
    setSavingAutoConfirm(true);
    const newValue = !autoConfirmImport;
    try {
      await systemConfigService.updateConfig('auto_confirm_out_of_stock_imports', newValue);
      setAutoConfirmImport(newValue);
      showToast(newValue ? 'Đã bật tự động xác nhận phiếu nhập' : 'Đã tắt tự động xác nhận phiếu nhập');
    } catch (err) {
      console.error(err);
      showToast('Lỗi khi lưu cấu hình', 'error');
    } finally {
      setSavingAutoConfirm(false);
    }
  };

  const handleSaveReturnCost = async () => {
    setSavingReturnCost(true);
    try {
      await systemConfigService.updateConfig('return_cost_per_platform', JSON.stringify(returnCosts));
      showToast('Đã lưu cấu hình chi phí hoàn hàng');
    } catch (err) {
      console.error(err);
      showToast('Lỗi khi lưu cấu hình', 'error');
    } finally {
      setSavingReturnCost(false);
    }
  };

  const handleGeocodeShop = async (targetAddress) => {
    const addr = targetAddress || shopAddress;
    if (!addr) {
      showToast('Vui lòng nhập địa chỉ shop trước', 'error');
      return;
    }
    setGeocodingShop(true);
    try {
      const coords = await locationService.geocodeAddress(addr);
      if (coords && coords.lat && coords.lng) {
        setShopCoordinates({ lat: coords.lat, lng: coords.lng });
        showToast(`Đã nhận diện tọa độ GPS: [${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)}]`);
      } else {
        showToast('Không tìm thấy tọa độ chính xác cho địa chỉ này, vui lòng kiểm tra lại tên quận/tỉnh', 'error');
      }
    } catch (err) {
      console.error(err);
      showToast('Lỗi khi tìm tọa độ', 'error');
    } finally {
      setGeocodingShop(false);
    }
  };

  const handleTestGoongKey = async () => {
    if (!goongApiKey.trim()) {
      showToast('Vui lòng nhập Goong API Key trước khi kiểm tra', 'error');
      return;
    }
    setTestingGoongKey(true);
    setGoongKeyStatus(null);
    try {
      const res = await locationService.testGoongKey(goongApiKey.trim());
      setGoongKeyStatus(res);
      if (res.success) {
        showToast(res.message);
        locationService.setGoongApiKey(goongApiKey.trim());
      } else {
        showToast(res.message, 'error');
      }
    } catch (err) {
      setGoongKeyStatus({ success: false, message: err.message });
      showToast(err.message, 'error');
    } finally {
      setTestingGoongKey(false);
    }
  };

  const handleSaveWebsiteSettings = async () => {
    setSavingWebsiteSettings(true);
    try {
      await Promise.all([
        systemConfigService.updateConfig('express_shipping_fee', expressShippingFee),
        systemConfigService.updateConfig('standard_shipping_threshold', standardShippingThreshold),
        systemConfigService.updateConfig('standard_shipping_fee_below', standardShippingFeeBelow),
        systemConfigService.updateConfig('shop_address', shopAddress),
        systemConfigService.updateConfig('shop_coordinates', JSON.stringify(shopCoordinates)),
        systemConfigService.updateConfig('express_max_distance', expressMaxDistance),
        systemConfigService.updateConfig('express_base_fee', expressBaseFee),
        systemConfigService.updateConfig('express_per_km_fee', expressPerKmFee),
        systemConfigService.updateConfig('goong_api_key', goongApiKey.trim()),
        systemConfigService.updateConfig('bank_transfer_info', bankTransferInfo),
      ]);
      locationService.setGoongApiKey(goongApiKey.trim());
      showToast('Đã lưu cấu hình website, địa chỉ Shop & Goong Maps API thành công');
    } catch (err) {
      console.error(err);
      showToast('Lỗi khi lưu cấu hình website', 'error');
    } finally {
      setSavingWebsiteSettings(false);
    }
  };

  // Tự động lưu địa chỉ Shop khi xác nhận từ modal
  const handleShopAddressConfirm = async (data) => {
    const newAddr = data?.fullAddress || '';
    if (!newAddr) return;

    setShopAddress(newAddr);
    let newCoords = shopCoordinates;
    if (data.coords && data.coords.lat && data.coords.lng) {
      newCoords = data.coords;
      setShopCoordinates(newCoords);
    }

    try {
      const updates = [systemConfigService.updateConfig('shop_address', newAddr)];
      if (newCoords && newCoords.lat && newCoords.lng) {
        updates.push(systemConfigService.updateConfig('shop_coordinates', JSON.stringify(newCoords)));
      }
      await Promise.all(updates);
      showToast('Đã tự động lưu địa chỉ cửa hàng và tọa độ GPS vào hệ thống!');
    } catch (err) {
      console.error('Lỗi khi tự động lưu địa chỉ shop:', err);
      showToast('Đã cập nhật giao diện. Vui lòng bấm "Lưu cài đặt Website" để hoàn tất.', 'info');
    }
  };

  const handleSyncFund = async (target) => {
    const newAmount = syncValues[target];
    if (newAmount === undefined || newAmount < 0) {
      return showToast('Số tiền không hợp lệ', 'error');
    }
    setSyncingTarget(target);
    try {
      await fundService.syncFund({
        target,
        newAmount: Number(newAmount),
        note: target === 'total_fund' ? 'Đồng bộ hệ thống (Tổng tài sản)' : `Đồng bộ hệ thống (Quỹ ${target})`,
        created_by: 'Admin'
      });
      showToast('Đồng bộ số dư thành công');
      fetchData();
    } catch (err) {
      console.error(err);
      showToast(err.response?.data?.message || 'Lỗi khi đồng bộ tài sản', 'error');
    } finally {
      setSyncingTarget(null);
    }
  };

  const handleSyncAd = async (platform) => {
    const val = Number(adSyncValues[platform]);
    if (isNaN(val) || val < 0) {
      showToast('Số tiền không hợp lệ', 'error');
      return;
    }
    setSyncingAdTarget(platform);
    try {
      const res = await adCostService.syncAdCost({ platform, actualBalance: val });
      showToast(res.data?.message || 'Đồng bộ thành công');
      fetchData();
    } catch (err) {
      showToast(err.response?.data?.message || 'Lỗi khi đồng bộ', 'error');
    } finally {
      setSyncingAdTarget(null);
    }
  };

  const handleToggleCarrierCodAccount = async (carrierId) => {
    const nextAccounts = carrierCodAccounts.includes(carrierId)
      ? carrierCodAccounts.filter(id => id !== carrierId)
      : [...carrierCodAccounts, carrierId];
    setCarrierCodAccounts(nextAccounts);
    setSavingCarrierAccounts(true);
    try {
      await systemConfigService.updateConfig('carrier_cod_accounts', nextAccounts);
      showToast('Đã cập nhật tài khoản nhận tiền COD theo đơn vị vận chuyển');
      await fetchData();
    } catch (err) {
      console.error(err);
      setCarrierCodAccounts(carrierCodAccounts);
      showToast('Không thể cập nhật tài khoản COD', 'error');
    } finally {
      setSavingCarrierAccounts(false);
    }
  };

  const renderPackagingConfigCard = (method, title, subtitle, icon, themeColor) => {
    const configData = configs[method];
    const isSaving = saving[method];

    return (
      <div className="bg-white rounded-2xl border border-stone-200/80 shadow-xs p-5 sm:p-6 flex flex-col h-full hover:border-stone-300 transition-colors">
        {/* Card Header */}
        <div className="flex items-center justify-between pb-4 mb-4 border-b border-stone-100">
          <div className="flex items-center gap-3.5">
            <div className={`w-11 h-11 rounded-xl ${themeColor === 'amber' ? 'bg-amber-50 text-amber-700 border border-amber-200/60' : 'bg-blue-50 text-blue-700 border border-blue-200/60'} flex items-center justify-center shrink-0 shadow-xs`}>
              <span className="material-symbols-outlined text-[24px]">{icon}</span>
            </div>
            <div>
              <h3 className="text-[15px] font-bold text-stone-900 leading-tight">{title}</h3>
              <p className="text-[12px] text-stone-500 mt-0.5">{subtitle}</p>
            </div>
          </div>
          <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-stone-100 text-stone-600 font-mono">
            {configData.length} vật liệu
          </span>
        </div>

        {/* Materials List */}
        <div className="flex-1 space-y-3 mb-6">
          {configData.length === 0 ? (
            <div className="text-center py-10 px-4 border-2 border-dashed border-stone-200 rounded-xl bg-stone-50/50">
              <span className="material-symbols-outlined text-stone-400 text-3xl mb-1">inventory</span>
              <p className="text-[13px] font-medium text-stone-600">Chưa cấu hình vật liệu nào</p>
              <p className="text-[11.5px] text-stone-400 mt-0.5">Bấm "Thêm vật liệu" để chọn hộp, xốp, túi đóng gói</p>
            </div>
          ) : (
            configData.map((item, idx) => (
              <div key={idx} className="flex items-end gap-3 bg-stone-50/80 p-3 rounded-xl border border-stone-200/60 hover:border-stone-300 transition-colors">
                <div className="flex-1 min-w-0">
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-stone-500 mb-1.5">
                    Nguyên vật liệu #{idx + 1}
                  </label>
                  <SearchableSelect
                    value={item.material_id}
                    onChange={(val) => handleChangeMaterial(method, idx, 'material_id', val)}
                    placeholder="-- Chọn nguyên vật liệu đóng gói --"
                    options={materialsList.map(m => materialSelectOption(m, `${m.name} (${m.unit})`))}
                  />
                </div>
                <div className="w-24 shrink-0">
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-stone-500 mb-1.5 text-center">
                    Số lượng
                  </label>
                  <input
                    type="number"
                    min="0.1"
                    step="any"
                    value={item.quantity}
                    onChange={(e) => handleChangeMaterial(method, idx, 'quantity', Number(e.target.value))}
                    className="w-full border border-stone-200 rounded-lg px-2.5 py-2 text-[13px] font-bold text-center focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary bg-white shadow-2xs"
                  />
                </div>
                <div className="shrink-0">
                  <button
                    onClick={() => handleRemoveMaterial(method, idx)}
                    className="w-9 h-9 flex items-center justify-center text-stone-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                    title="Xóa vật liệu này"
                  >
                    <span className="material-symbols-outlined text-[20px]">delete</span>
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Card Footer Actions */}
        <div className="flex items-center justify-between pt-4 border-t border-stone-100 mt-auto">
          <button
            onClick={() => handleAddMaterial(method)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-[12.5px] font-bold text-stone-700 bg-stone-100 hover:bg-stone-200 rounded-xl transition-colors shadow-2xs"
          >
            <span className="material-symbols-outlined text-[18px]">add</span>
            <span>Thêm vật liệu</span>
          </button>
          <button
            onClick={() => handleSave(method)}
            disabled={isSaving}
            className="inline-flex items-center gap-2 px-5 py-2 bg-primary hover:bg-primary/90 text-white text-[12.5px] font-bold rounded-xl shadow-xs hover:shadow-sm disabled:opacity-60 transition-all"
          >
            {isSaving ? (
              <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
            ) : (
              <span className="material-symbols-outlined text-[18px]">save</span>
            )}
            <span>Lưu cấu hình</span>
          </button>
        </div>
      </div>
    );
  };

  const navTabs = [
    { id: 'appearance', label: 'Giao Diện', icon: 'palette', badge: 'Màu sắc thương hiệu' },
    { id: 'website', label: 'Website & Giao Hàng', icon: 'language', badge: 'Khách hàng' },
    { id: 'packaging', label: 'Đóng Gói & Kho', icon: 'inventory_2', badge: 'Tự động trừ kho' },
    { id: 'finance', label: 'Tài Sản & Chi Phí', icon: 'account_balance', badge: 'Quỹ & Hoàn' },
    { id: 'automation', label: 'AI & Tự Động Hóa', icon: 'precision_manufacturing', badge: 'GPT-5.4 & Quy trình' },
  ];

  return (
    <Layout>
      {/* Toast Notification */}
      {toast && (
        <div className={`fixed bottom-6 right-6 px-5 py-3.5 rounded-2xl shadow-xl text-sm font-semibold z-50 flex items-center gap-2.5 animate-[toastIn_0.3s_ease] ${toast.type === 'error' ? 'bg-red-50 text-red-700 border border-red-200' : 'bg-emerald-50 text-emerald-800 border border-emerald-200'}`}>
          <span className="material-symbols-outlined text-[20px]">{toast.type === 'error' ? 'error' : 'check_circle'}</span>
          <span>{toast.message}</span>
        </div>
      )}

      {/* Page Header */}
      <div className="mb-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-stone-900 tracking-tight">Cài đặt hệ thống</h1>
            <p className="text-xs sm:text-sm text-stone-500 mt-1">Cấu hình tự động hóa, phí vận chuyển và đồng bộ quỹ cửa hàng</p>
          </div>
          <div className="flex items-center gap-2 self-start sm:self-auto">
            <button
              onClick={fetchData}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-stone-600 bg-white hover:bg-stone-50 border border-stone-200/80 rounded-xl transition-all shadow-2xs disabled:opacity-50"
              title="Tải lại toàn bộ dữ liệu"
            >
              <span className={`material-symbols-outlined text-[18px] ${loading ? 'animate-spin' : ''}`}>refresh</span>
              <span>Làm mới</span>
            </button>
          </div>
        </div>

        {/* Tab Bar Navigation (Segmented Pill Bar) */}
        <div className="mt-6 p-1.5 bg-stone-100/90 rounded-2xl border border-stone-200/70 flex flex-wrap gap-1.5 shadow-inner">
          {navTabs.map(tab => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex-1 min-w-[150px] sm:min-w-[170px] flex items-center gap-2.5 px-4 py-2.5 rounded-xl text-xs font-bold transition-all duration-200 select-none ${
                  isActive
                    ? 'bg-white text-primary shadow-sm border border-stone-200/80 scale-[1.01]'
                    : 'text-stone-600 hover:text-stone-900 hover:bg-white/60'
                }`}
              >
                <span className={`material-symbols-outlined text-[20px] ${isActive ? 'text-primary' : 'text-stone-400'}`}>
                  {tab.icon}
                </span>
                <div className="flex flex-col text-left leading-tight">
                  <span className="text-[13px]">{tab.label}</span>
                  <span className={`text-[10px] font-normal mt-0.5 ${isActive ? 'text-primary/70 font-semibold' : 'text-stone-400'}`}>
                    {tab.badge}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {loading ? (
        <div className="flex flex-col items-center justify-center py-28 bg-white rounded-2xl border border-stone-200/80 shadow-xs">
          <span className="w-10 h-10 border-3 border-primary/30 border-t-primary rounded-full animate-spin mb-3"></span>
          <p className="text-xs font-semibold text-stone-500">Đang đồng bộ dữ liệu cài đặt hệ thống...</p>
        </div>
      ) : (
        <div>
          {activeTab === 'appearance' && (
            <div className="space-y-6 animate-[fadeIn_0.2s_ease-out]">
              <section className="overflow-hidden rounded-3xl border border-stone-200/80 bg-white shadow-sm">
                <div className="border-b border-stone-100 bg-gradient-to-r from-primary-container/70 via-white to-tertiary-container/30 px-6 py-6 sm:px-8">
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <div className="mb-2 inline-flex items-center gap-2 rounded-full border border-primary/15 bg-white/80 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.16em] text-primary">
                        <span className="material-symbols-outlined text-[16px]">palette</span>
                        Nhận diện Candlet
                      </div>
                      <h2 className="text-xl font-bold text-stone-900 sm:text-2xl">Tông màu chủ đạo</h2>
                      <p className="mt-1 max-w-2xl text-sm leading-relaxed text-stone-500">
                        Chọn một bộ màu có sẵn và quyết định nơi áp dụng. Thay đổi sẽ hiển thị ngay trên mọi thiết bị.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleApplyTheme}
                      disabled={savingTheme}
                      className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-bold text-white shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {savingTheme ? (
                        <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                      ) : (
                        <span className="material-symbols-outlined text-[18px]">check</span>
                      )}
                      Áp dụng giao diện
                    </button>
                  </div>
                </div>

                <div className="p-6 sm:p-8">
                  <div className="mb-6">
                    <p className="mb-2.5 text-xs font-bold uppercase tracking-[0.14em] text-stone-500">Phạm vi áp dụng</p>
                    <div className="inline-flex w-full flex-col gap-1 rounded-2xl border border-stone-200 bg-stone-100/80 p-1.5 sm:w-auto sm:flex-row">
                      {[
                        { id: 'admin', label: 'Chỉ Admin', icon: 'space_dashboard' },
                        { id: 'shop', label: 'Chỉ Shop', icon: 'storefront' },
                      ].map((scope) => (
                        <button
                          key={scope.id}
                          type="button"
                          onClick={() => setThemeScope(scope.id)}
                          className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition-all ${
                            themeScope === scope.id
                              ? 'bg-white text-primary shadow-sm ring-1 ring-stone-200'
                              : 'text-stone-500 hover:bg-white/60 hover:text-stone-800'
                          }`}
                        >
                          <span className="material-symbols-outlined text-[18px]">{scope.icon}</span>
                          {scope.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-5">
                    {THEME_PRESETS.map((preset) => {
                      const selected = themePreset === preset.id;
                      const activeOnAdmin = themeConfig.adminPreset === preset.id;
                      const activeOnShop = themeConfig.shopPreset === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => setThemePreset(preset.id)}
                          className={`group overflow-hidden rounded-2xl border-2 bg-white text-left transition-all hover:-translate-y-1 hover:shadow-lg ${
                            selected ? 'border-primary shadow-md ring-4 ring-primary/10' : 'border-stone-200/80'
                          }`}
                        >
                          <div className="flex h-24" style={{ backgroundColor: preset.colors.background }}>
                            <div className="w-[48%]" style={{ backgroundColor: preset.colors.primary }} />
                            <div className="w-[22%]" style={{ backgroundColor: preset.colors.accent }} />
                            <div className="flex flex-1 items-center justify-center" style={{ backgroundColor: preset.colors.soft }}>
                              <span className="h-7 w-7 rounded-full shadow-sm ring-4 ring-white/60" style={{ backgroundColor: preset.colors.highlight }} />
                            </div>
                          </div>
                          <div className="p-4">
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <h3 className="text-sm font-bold text-stone-900">{preset.name}</h3>
                                <p className="mt-1 min-h-10 text-[11px] leading-relaxed text-stone-500">{preset.description}</p>
                              </div>
                              <span className={`material-symbols-outlined text-[21px] ${selected ? 'text-primary' : 'text-stone-300'}`}>
                                {selected ? 'check_circle' : 'circle'}
                              </span>
                            </div>
                            {(activeOnAdmin || activeOnShop) && (
                              <div className="mt-3 flex flex-wrap gap-1.5 border-t border-stone-100 pt-3">
                                {activeOnAdmin && <span className="rounded-full bg-primary-container px-2 py-1 text-[10px] font-bold text-primary">Admin đang dùng</span>}
                                {activeOnShop && <span className="rounded-full bg-amber-50 px-2 py-1 text-[10px] font-bold text-amber-700">Shop đang dùng</span>}
                              </div>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </section>

              <section className="overflow-hidden rounded-3xl border border-[#3f294d] bg-[#17101e] text-white shadow-[0_18px_55px_rgba(35,16,44,0.18)]">
                <div className="grid lg:grid-cols-[minmax(0,1fr)_360px]">
                  <div className="relative overflow-hidden px-6 py-7 sm:px-8 sm:py-9">
                    <div className="pointer-events-none absolute -left-20 -top-28 h-64 w-64 rounded-full bg-[#ff781f]/15 blur-3xl" />
                    <div className="pointer-events-none absolute -bottom-24 right-0 h-56 w-56 rounded-full bg-purple-600/20 blur-3xl" />
                    <div className="relative z-10">
                      <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-orange-300/20 bg-orange-400/10 px-3 py-1 text-[10px] font-black uppercase tracking-[0.18em] text-orange-200">
                        <span className="material-symbols-outlined text-[16px]">dark_mode</span>
                        Trang trí theo mùa
                      </div>
                      <h2 className="font-serif-display text-3xl font-bold text-white sm:text-4xl">Halloween tại Candlet</h2>
                      <p className="mt-2 max-w-2xl text-sm leading-6 text-[#cfc2d8]">
                        Đổi toàn bộ tông màu Shop sang tím mận, cam bí ngô và kem ánh trăng; đồng thời trang trí trực tiếp header, navbar, nút bấm, card sản phẩm và footer mà không phủ hiệu ứng lên nội dung.
                      </p>

                      <div className="mt-6 flex flex-col gap-4 sm:flex-row sm:items-center">
                        <button
                          type="button"
                          role="switch"
                          aria-checked={themeConfig.halloweenEnabled}
                          onClick={handleToggleHalloween}
                          disabled={savingTheme}
                          className={`group inline-flex min-w-[210px] items-center justify-between gap-4 rounded-2xl border px-4 py-3 text-left transition-all disabled:cursor-wait disabled:opacity-60 ${themeConfig.halloweenEnabled
                            ? 'border-orange-400/50 bg-orange-500/15 shadow-[0_0_24px_rgba(249,115,22,0.14)]'
                            : 'border-white/15 bg-white/5 hover:bg-white/10'
                          }`}
                        >
                          <span>
                            <span className="block text-sm font-bold">{themeConfig.halloweenEnabled ? 'Đang hoạt động' : 'Đang tắt'}</span>
                            <span className="mt-0.5 block text-[10px] text-[#aa9ab7]">Chỉ áp dụng cho trang Shop</span>
                          </span>
                          <span className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${themeConfig.halloweenEnabled ? 'bg-orange-500' : 'bg-white/20'}`}>
                            <span className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow-md transition-transform ${themeConfig.halloweenEnabled ? 'translate-x-6' : 'translate-x-1'}`} />
                          </span>
                        </button>
                        <p className="flex items-center gap-2 text-xs font-semibold text-[#aa9ab7]">
                          <span className={`h-2 w-2 rounded-full ${themeConfig.halloweenEnabled ? 'animate-pulse bg-emerald-400' : 'bg-stone-500'}`} />
                          {themeConfig.halloweenEnabled
                            ? 'Khách truy cập đang thấy giao diện Halloween'
                            : themeConfig.christmasEnabled
                              ? 'Chủ đề Giáng sinh đang hoạt động'
                              : 'Trang Shop đang dùng giao diện thông thường'}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="relative min-h-56 overflow-hidden border-t border-white/10 bg-gradient-to-br from-[#261531] via-[#160e20] to-[#35130b] lg:border-l lg:border-t-0">
                    <div className="absolute right-7 top-6 h-20 w-20 rounded-full bg-[#ffd992] shadow-[0_0_45px_rgba(255,190,90,0.5)]" />
                    <span className="absolute left-8 top-10 text-3xl text-[#17101e]">⌁</span>
                    <span className="absolute left-24 top-20 rotate-12 text-2xl text-[#09070d]">⌁</span>
                    <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/60 to-transparent" />
                    <span className="absolute bottom-7 left-10 material-symbols-outlined text-[58px] text-orange-500 drop-shadow-[0_0_12px_rgba(249,115,22,0.45)]">deceased</span>
                    <span className="absolute bottom-5 right-12 material-symbols-outlined text-[72px] text-orange-400 drop-shadow-[0_0_16px_rgba(249,115,22,0.45)]">skull</span>
                    <div className="absolute bottom-4 left-1/2 -translate-x-1/2 rounded-full border border-orange-300/20 bg-black/35 px-3 py-1 text-[9px] font-black uppercase tracking-[0.2em] text-orange-200 backdrop-blur-sm">
                      Seasonal preview
                    </div>
                  </div>
                </div>
              </section>

              <section className="overflow-hidden rounded-3xl border border-[#285e4d] bg-[#092f28] text-white shadow-[0_18px_55px_rgba(18,76,58,0.18)]">
                <div className="grid lg:grid-cols-[minmax(0,1fr)_360px]">
                  <div className="relative overflow-hidden px-6 py-7 sm:px-8 sm:py-9">
                    <div className="pointer-events-none absolute -left-20 -top-28 h-64 w-64 rounded-full bg-emerald-400/10 blur-3xl" />
                    <div className="pointer-events-none absolute -bottom-24 right-0 h-56 w-56 rounded-full bg-red-500/15 blur-3xl" />
                    <div className="relative z-10">
                      <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-amber-200/20 bg-amber-200/10 px-3 py-1 text-[10px] font-black uppercase tracking-[0.18em] text-amber-100">
                        <span className="material-symbols-outlined text-[16px]">ac_unit</span>
                        Trang trí theo mùa
                      </div>
                      <h2 className="font-serif-display text-3xl font-bold text-white sm:text-4xl">Giáng sinh tại Candlet</h2>
                      <p className="mt-2 max-w-2xl text-sm leading-6 text-[#c8ddd5]">
                        Phủ tông xanh thông, đỏ berry và vàng ánh nến lên trang Shop; kèm tuyết nhẹ, cành thông, dây đèn, banner quà tặng và các điểm nhấn lễ hội tối ưu cho cả desktop lẫn mobile.
                      </p>

                      <div className="mt-6 flex flex-col gap-4 sm:flex-row sm:items-center">
                        <button
                          type="button"
                          role="switch"
                          aria-checked={themeConfig.christmasEnabled}
                          onClick={handleToggleChristmas}
                          disabled={savingTheme}
                          className={`group inline-flex min-w-[210px] items-center justify-between gap-4 rounded-2xl border px-4 py-3 text-left transition-all disabled:cursor-wait disabled:opacity-60 ${themeConfig.christmasEnabled
                            ? 'border-amber-200/50 bg-white/10 shadow-[0_0_24px_rgba(245,211,143,0.12)]'
                            : 'border-white/15 bg-white/5 hover:bg-white/10'
                          }`}
                        >
                          <span>
                            <span className="block text-sm font-bold">{themeConfig.christmasEnabled ? 'Đang hoạt động' : 'Đang tắt'}</span>
                            <span className="mt-0.5 block text-[10px] text-[#9fc0b3]">Chỉ áp dụng cho trang Shop</span>
                          </span>
                          <span className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${themeConfig.christmasEnabled ? 'bg-red-500' : 'bg-white/20'}`}>
                            <span className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow-md transition-transform ${themeConfig.christmasEnabled ? 'translate-x-6' : 'translate-x-1'}`} />
                          </span>
                        </button>
                        <p className="flex items-center gap-2 text-xs font-semibold text-[#9fc0b3]">
                          <span className={`h-2 w-2 rounded-full ${themeConfig.christmasEnabled ? 'animate-pulse bg-amber-300' : 'bg-stone-500'}`} />
                          {themeConfig.christmasEnabled ? 'Khách truy cập đang thấy giao diện Giáng sinh' : 'Chủ đề Giáng sinh đang tắt'}
                        </p>
                      </div>
                      <p className="mt-4 text-[11px] text-[#82a99a]">Khi bật Giáng sinh, các chủ đề khác sẽ tự tắt để giao diện luôn đồng nhất.</p>
                    </div>
                  </div>

                  <div className="relative min-h-56 overflow-hidden border-t border-white/10 bg-gradient-to-br from-[#124b3c] via-[#092f28] to-[#812d31] lg:border-l lg:border-t-0">
                    <div className="absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-white/5 to-transparent" />
                    <span className="absolute left-8 top-7 text-lg text-white/80">✦</span>
                    <span className="absolute right-12 top-12 text-sm text-amber-100/80">✧</span>
                    <span className="absolute left-20 top-24 text-xs text-white/60">✦</span>
                    <span className="material-symbols-outlined absolute bottom-3 left-1/2 -translate-x-1/2 text-[150px] leading-none text-emerald-300/90 drop-shadow-[0_10px_15px_rgba(0,0,0,0.25)]">park</span>
                    <span className="absolute bottom-8 left-[43%] h-3 w-3 rounded-full bg-red-400 shadow-[0_0_10px_rgba(248,113,113,.7)]" />
                    <span className="absolute bottom-16 right-[38%] h-3 w-3 rounded-full bg-amber-300 shadow-[0_0_10px_rgba(252,211,77,.7)]" />
                    <div className="absolute bottom-4 left-1/2 -translate-x-1/2 rounded-full border border-amber-200/20 bg-black/30 px-3 py-1 text-[9px] font-black uppercase tracking-[0.2em] text-amber-100 backdrop-blur-sm">
                      Christmas preview
                    </div>
                  </div>
                </div>
              </section>

            </div>
          )}

          {/* ========================================================================= */}
          {/* TAB 1: WEBSITE & GIAO HÀNG */}
          {/* ========================================================================= */}
          {activeTab === 'website' && (
            <div className="space-y-6 animate-[fadeIn_0.2s_ease-out]">
              <div className="bg-white rounded-2xl border border-stone-200/80 shadow-xs p-6 sm:p-7">
                {/* Header Card */}
                <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 pb-6 border-b border-stone-100">
                  <div>
                    <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-sky-50 border border-sky-200/70 text-sky-700 text-[11px] font-bold mb-2">
                      <span className="material-symbols-outlined text-[14px]">public</span>
                      <span>Trang Khách Hàng (Storefront)</span>
                    </div>
                    <h2 className="text-lg sm:text-xl font-bold text-stone-900">Chính sách phí giao hàng Website</h2>
                    <p className="text-xs sm:text-sm text-stone-500 mt-1 max-w-2xl leading-relaxed">
                      Thiết lập mức phí khách hàng phải trả khi mua nến thơm tại website. Thay đổi được áp dụng ngay lập tức cho giỏ hàng và thanh toán.
                    </p>
                  </div>

                  <button
                    onClick={handleSaveWebsiteSettings}
                    disabled={savingWebsiteSettings}
                    className="inline-flex items-center justify-center gap-2 px-6 py-2.5 bg-primary hover:bg-primary/90 text-white text-xs sm:text-sm font-bold rounded-xl shadow-xs hover:shadow-md disabled:opacity-60 transition-all shrink-0 self-start sm:self-auto"
                  >
                    {savingWebsiteSettings ? (
                      <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    ) : (
                      <span className="material-symbols-outlined text-[18px]">save</span>
                    )}
                    <span>Lưu cài đặt Website</span>
                  </button>
                </div>

                {/* 2 Input Cards for Standard Shipping */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mt-6">
                  {/* Card 1: Ngưỡng Freeship */}
                  <div className="bg-gradient-to-br from-emerald-50/70 to-green-50/40 border border-emerald-200/80 rounded-2xl p-5 relative overflow-hidden">
                    <div className="flex items-center gap-3 mb-3">
                      <div className="w-9 h-9 rounded-xl bg-emerald-500/10 text-emerald-700 border border-emerald-300/60 flex items-center justify-center">
                        <span className="material-symbols-outlined text-[20px]">local_shipping</span>
                      </div>
                      <div>
                        <h4 className="text-xs sm:text-[13px] font-bold text-stone-900">Ngưỡng Freeship Tiêu Chuẩn</h4>
                        <p className="text-[11px] text-stone-500">Đơn hàng từ mức này = Miễn phí giao hàng</p>
                      </div>
                    </div>
                    <div className="relative mt-2">
                      <input
                        type="number"
                        min="0"
                        step="10000"
                        value={standardShippingThreshold}
                        onChange={(e) => setStandardShippingThreshold(Number(e.target.value))}
                        className="w-full border border-emerald-300 rounded-xl px-4 py-2.5 text-lg font-bold text-right focus:outline-none focus:ring-2 focus:ring-emerald-400/30 pr-9 bg-white shadow-2xs"
                      />
                      <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-extrabold text-emerald-700">đ</span>
                    </div>
                    <p className="text-[11px] text-stone-500 mt-2 text-right font-mono font-semibold">
                      = {standardShippingThreshold.toLocaleString('vi-VN')} VNĐ
                    </p>
                  </div>

                  {/* Card 2: Phí ship thường */}
                  <div className="bg-gradient-to-br from-blue-50/70 to-sky-50/40 border border-blue-200/80 rounded-2xl p-5 relative overflow-hidden">
                    <div className="flex items-center gap-3 mb-3">
                      <div className="w-9 h-9 rounded-xl bg-blue-500/10 text-blue-700 border border-blue-300/60 flex items-center justify-center">
                        <span className="material-symbols-outlined text-[20px]">moped</span>
                      </div>
                      <div>
                        <h4 className="text-xs sm:text-[13px] font-bold text-stone-900">Phí Ship Tiêu Chuẩn</h4>
                        <p className="text-[11px] text-stone-500">Đơn hàng dưới ngưỡng Freeship</p>
                      </div>
                    </div>
                    <div className="relative mt-2">
                      <input
                        type="number"
                        min="0"
                        step="1000"
                        value={standardShippingFeeBelow}
                        onChange={(e) => setStandardShippingFeeBelow(Number(e.target.value))}
                        className="w-full border border-blue-300 rounded-xl px-4 py-2.5 text-lg font-bold text-right focus:outline-none focus:ring-2 focus:ring-blue-400/30 pr-9 bg-white shadow-2xs"
                      />
                      <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-extrabold text-blue-700">đ</span>
                    </div>
                    <p className="text-[11px] text-stone-500 mt-2 text-right font-mono font-semibold">
                      = {standardShippingFeeBelow.toLocaleString('vi-VN')} VNĐ
                    </p>
                  </div>
                </div>

                {/* Bank account used to create the customer-facing VietQR code. */}
                <div className="mt-6 p-5 rounded-2xl bg-sky-50/60 border border-sky-200/80 space-y-4">
                  <div className="flex items-start gap-3">
                    <span className="w-9 h-9 rounded-xl bg-sky-100 text-sky-700 border border-sky-200 flex items-center justify-center shrink-0">
                      <i className="ph-fill ph-bank text-lg"></i>
                    </span>
                    <div>
                      <h3 className="text-sm font-bold text-stone-900">Tài khoản nhận chuyển khoản tự động</h3>
                      <p className="text-xs text-stone-600 mt-0.5">Thông tin này được dùng để tạo VietQR. SePay sẽ xác minh tiền vào đúng số tài khoản ở backend.</p>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input value={bankTransferInfo.bankName} onChange={(e) => setBankTransferInfo({ ...bankTransferInfo, bankName: e.target.value })} placeholder="Tên ngân hàng, ví dụ MB Bank" className="w-full border border-sky-200 rounded-xl px-3.5 py-2.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-sky-300/40" />
                    <input value={bankTransferInfo.bankId} onChange={(e) => setBankTransferInfo({ ...bankTransferInfo, bankId: e.target.value.trim() })} placeholder="Mã BIN VietQR, ví dụ 970422" className="w-full border border-sky-200 rounded-xl px-3.5 py-2.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-sky-300/40" />
                    <input value={bankTransferInfo.accountNo} onChange={(e) => setBankTransferInfo({ ...bankTransferInfo, accountNo: e.target.value.replace(/\s/g, '') })} placeholder="Số tài khoản nhận tiền" className="w-full border border-sky-200 rounded-xl px-3.5 py-2.5 text-sm font-mono bg-white focus:outline-none focus:ring-2 focus:ring-sky-300/40" />
                    <input value={bankTransferInfo.accountName} onChange={(e) => setBankTransferInfo({ ...bankTransferInfo, accountName: e.target.value.toUpperCase() })} placeholder="Tên chủ tài khoản" className="w-full border border-sky-200 rounded-xl px-3.5 py-2.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-sky-300/40" />
                  </div>
                  <p className="text-[11px] text-sky-800">Sau khi nhập, bấm “Lưu cài đặt Website”. `SEPAY_ACCOUNT_NUMBER` trên backend phải trùng số tài khoản này.</p>
                </div>

                {/* Visual Rule Preview */}
                <div className="mt-6 p-5 rounded-2xl bg-stone-50 border border-stone-200/80">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-stone-500 block mb-3">
                    Xem trước luật tính phí cho khách hàng
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 text-xs">
                    <div className="flex items-center gap-2.5 p-3 rounded-xl bg-white border border-stone-200/70">
                      <span className="w-7 h-7 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                        <i className="ph-bold ph-check text-sm"></i>
                      </span>
                      <span className="text-stone-700">
                        Đơn từ <strong className="text-stone-900">{standardShippingThreshold.toLocaleString('vi-VN')}đ</strong>: <strong className="text-emerald-600">Freeship (0đ)</strong>
                      </span>
                    </div>

                    <div className="flex items-center gap-2.5 p-3 rounded-xl bg-white border border-stone-200/70">
                      <span className="w-7 h-7 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center shrink-0">
                        <i className="ph-bold ph-tag text-sm"></i>
                      </span>
                      <span className="text-stone-700">
                        Đơn dưới ngưỡng: <strong className="text-blue-700">{standardShippingFeeBelow.toLocaleString('vi-VN')}đ</strong>
                      </span>
                    </div>

                    <div className="flex items-center gap-2.5 p-3 rounded-xl bg-white border border-stone-200/70">
                      <span className="w-7 h-7 rounded-lg bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                        <i className="ph-bold ph-lightning text-sm"></i>
                      </span>
                      <span className="text-stone-700">
                        Hỏa tốc $\le$ 2km: <strong className="text-amber-700">{expressBaseFee.toLocaleString('vi-VN')}đ</strong> (sau đó +{expressPerKmFee.toLocaleString('vi-VN')}đ/km, tối đa {expressMaxDistance}km)
                      </span>
                    </div>
                  </div>
                </div>

                {/* ========================================================================= */}
                {/* SECTION MỚI: ĐỊA CHỈ SHOP & CẤU HÌNH BÁN KÍNH HỎA TỐC                      */}
                {/* ========================================================================= */}
                <div className="mt-8 pt-6 border-t border-stone-100 space-y-5">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-xl bg-rose-500/10 text-rose-700 border border-rose-200 flex items-center justify-center">
                        <span className="material-symbols-outlined text-[20px]">store</span>
                      </div>
                      <div>
                        <h3 className="text-sm sm:text-base font-bold text-stone-900">
                          Địa chỉ Cửa hàng / Kho xuất phát (Mốc tính khoảng cách Hỏa Tốc)
                        </h3>
                        <p className="text-xs text-stone-500">
                          Địa chỉ này dùng làm điểm gốc (mốc 0km) để tính toán số km thực tế đến nhà khách hàng
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleGeocodeShop()}
                      disabled={geocodingShop}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold text-secondary bg-[#FAF5EE] hover:bg-[#F3E8DB] border border-primary-fixed transition-colors shadow-2xs self-start sm:self-auto"
                    >
                      <span className={`material-symbols-outlined text-[16px] ${geocodingShop ? 'animate-spin' : ''}`}>
                        {geocodingShop ? 'progress_activity' : 'my_location'}
                      </span>
                      <span>{geocodingShop ? 'Đang định vị...' : 'Xác thực tọa độ GPS'}</span>
                    </button>
                  </div>

                  {/* Bộ chọn địa chỉ Shop */}
                  <div className="bg-stone-50/70 p-4 sm:p-5 rounded-2xl border border-stone-200/80 space-y-4">
                    <AddressSelector
                      initialAddress={shopAddress}
                      onChange={(data) => {
                        if (data.fullAddress && data.fullAddress !== shopAddress) {
                          setShopAddress(data.fullAddress);
                        }
                        if (data.coords && data.coords.lat && data.coords.lng) {
                          setShopCoordinates(data.coords);
                        }
                      }}
                      onConfirm={handleShopAddressConfirm}
                      required={false}
                    />

                    {/* Hiển thị Tọa độ GPS của Shop */}
                    <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-stone-200/60 text-xs">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-stone-600">Tọa độ GPS hiện tại:</span>
                        {shopCoordinates.lat && shopCoordinates.lng ? (
                          <span className="font-mono font-bold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-lg border border-emerald-200">
                            Lat: {Number(shopCoordinates.lat).toFixed(4)}, Lng: {Number(shopCoordinates.lng).toFixed(4)}
                          </span>
                        ) : (
                          <span className="text-amber-700 bg-amber-50 px-2.5 py-1 rounded-lg border border-amber-200">
                            Chưa xác định tọa độ GPS (Nhấn "Xác thực tọa độ GPS")
                          </span>
                        )}
                      </div>

                      <span className="text-[11px] text-stone-400">
                        Địa chỉ đầy đủ: <strong className="text-stone-700">{shopAddress || 'Chưa nhập'}</strong>
                      </span>
                    </div>
                  </div>

                  {/* 3 Trường cấu hình quy tắc cước Hỏa Tốc */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
                    {/* Bán kính tối đa */}
                    <div className="bg-white p-4 rounded-xl border border-stone-200 shadow-2xs">
                      <label className="block text-[11px] font-bold text-stone-700 uppercase tracking-wider mb-1">
                        Bán kính hỏa tốc tối đa
                      </label>
                      <div className="relative mt-1">
                        <input
                          type="number"
                          min="1"
                          max="100"
                          value={expressMaxDistance}
                          onChange={(e) => setExpressMaxDistance(Number(e.target.value))}
                          className="w-full border border-stone-200 rounded-xl px-3.5 py-2 text-sm font-bold text-stone-900 pr-10 focus:outline-none focus:border-stone-800"
                        />
                        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-stone-400">km</span>
                      </div>
                      <p className="text-[10px] text-stone-500 mt-1">Khách ngoài phạm vi này sẽ không thể chọn Hỏa tốc</p>
                    </div>

                    {/* Phí 2km đầu */}
                    <div className="bg-white p-4 rounded-xl border border-stone-200 shadow-2xs">
                      <label className="block text-[11px] font-bold text-stone-700 uppercase tracking-wider mb-1">
                        Phí 2km đầu tiên
                      </label>
                      <div className="relative mt-1">
                        <input
                          type="number"
                          min="0"
                          step="1000"
                          value={expressBaseFee}
                          onChange={(e) => setExpressBaseFee(Number(e.target.value))}
                          className="w-full border border-stone-200 rounded-xl px-3.5 py-2 text-sm font-bold text-stone-900 pr-8 focus:outline-none focus:border-stone-800"
                        />
                        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-stone-400">đ</span>
                      </div>
                      <p className="text-[10px] text-stone-500 mt-1">Cước cố định áp dụng cho đơn $\le$ 2km</p>
                    </div>

                    {/* Phí mỗi km tiếp theo */}
                    <div className="bg-white p-4 rounded-xl border border-stone-200 shadow-2xs">
                      <label className="block text-[11px] font-bold text-stone-700 uppercase tracking-wider mb-1">
                        Phí mỗi km tiếp theo
                      </label>
                      <div className="relative mt-1">
                        <input
                          type="number"
                          min="0"
                          step="500"
                          value={expressPerKmFee}
                          onChange={(e) => setExpressPerKmFee(Number(e.target.value))}
                          className="w-full border border-stone-200 rounded-xl px-3.5 py-2 text-sm font-bold text-stone-900 pr-12 focus:outline-none focus:border-stone-800"
                        />
                        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-stone-400">đ/km</span>
                      </div>
                      <p className="text-[10px] text-stone-500 mt-1">Cộng thêm cho mỗi km sau mốc 2km</p>
                    </div>
                  </div>

                  {/* ========================================================================= */}
                  {/* CẤU HÌNH GOONG MAPS API KEY                                              */}
                  {/* ========================================================================= */}
                  <div className="mt-8 pt-6 border-t border-stone-200/80">
                    <div className="bg-gradient-to-br from-amber-50/70 via-white to-stone-50 rounded-2xl p-5 sm:p-6 border border-amber-200/90 shadow-xs space-y-4">
                      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                        <div className="flex items-start gap-3">
                          <div className="w-10 h-10 rounded-2xl bg-secondary text-white flex items-center justify-center shrink-0 shadow-xs">
                            <i className="ph-fill ph-navigation-arrow text-xl"></i>
                          </div>
                          <div>
                            <div className="flex items-center gap-2 flex-wrap">
                              <h4 className="text-sm sm:text-base font-bold text-stone-900">
                                Goong Maps API (Gợi ý địa chỉ chính xác)
                              </h4>
                              <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200">
                                Khuyến nghị
                              </span>
                            </div>
                            <p className="text-xs text-stone-600 mt-0.5 leading-relaxed">
                              Goong Maps cung cấp gợi ý địa chỉ chính xác nhất tại Việt Nam (số nhà, tên đường, ngõ/hẻm) — tương tự các app giao hàng. Miễn phí 30.000 req/tháng, không cần thẻ tín dụng.
                            </p>
                          </div>
                        </div>

                        <a
                          href="https://account.goong.io/"
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-secondary bg-white hover:bg-amber-50 border border-amber-300 transition-colors shrink-0 shadow-2xs self-start sm:self-auto"
                        >
                          <i className="ph-bold ph-arrow-square-out text-sm"></i>
                          <span>Đăng ký miễn phí tại goong.io</span>
                        </a>
                      </div>

                      {/* Ô nhập Key & Nút kiểm tra */}
                      <div className="space-y-2">
                        <label className="block text-[11px] font-bold uppercase tracking-wider text-stone-600">
                          Goong Maps REST API Key
                        </label>
                        <div className="flex flex-col sm:flex-row gap-2.5">
                          <div className="relative flex-1">
                            <input
                              type={showGoongKey ? 'text' : 'password'}
                              value={goongApiKey}
                              onChange={(e) => {
                                setGoongApiKey(e.target.value);
                                setGoongKeyStatus(null);
                              }}
                              placeholder="Nhập API Key từ Goong Console (VD: 8hAkq9...)"
                              className="w-full border border-stone-300 rounded-xl px-4 py-2.5 pl-10 pr-10 text-xs sm:text-sm font-mono text-stone-900 bg-white focus:outline-none focus:border-secondary focus:ring-1 focus:ring-secondary shadow-2xs placeholder:text-stone-400"
                            />
                            <i className="ph-bold ph-key absolute left-3.5 top-1/2 -translate-y-1/2 text-stone-400 text-sm"></i>
                            <button
                              type="button"
                              onClick={() => setShowGoongKey(!showGoongKey)}
                              className="absolute right-3.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700 text-xs cursor-pointer"
                              title={showGoongKey ? 'Ẩn key' : 'Hiện key'}
                            >
                              <i className={`ph-bold ${showGoongKey ? 'ph-eye-slash' : 'ph-eye'} text-sm`}></i>
                            </button>
                          </div>

                          <button
                            type="button"
                            onClick={handleTestGoongKey}
                            disabled={testingGoongKey || !goongApiKey.trim()}
                            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold text-stone-700 bg-white hover:bg-stone-100 border border-stone-300 transition-colors shadow-2xs disabled:opacity-50 cursor-pointer shrink-0"
                          >
                            <i className={`ph-bold ${testingGoongKey ? 'ph-spinner animate-spin' : 'ph-plugs-connected'} text-sm`}></i>
                            <span>{testingGoongKey ? 'Đang kiểm tra...' : 'Kiểm tra kết nối'}</span>
                          </button>
                        </div>

                        {/* Trạng thái kiểm tra key */}
                        {goongKeyStatus && (
                          <div className={`p-2.5 rounded-xl border text-xs flex items-center gap-2 animate-[fadeIn_0.15s_ease-out] ${goongKeyStatus.success ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : 'bg-rose-50 text-rose-800 border-rose-200'}`}>
                            <i className={`ph-bold ${goongKeyStatus.success ? 'ph-check-circle text-emerald-600' : 'ph-warning-circle text-rose-600'} text-base shrink-0`}></i>
                            <span className="font-medium">{goongKeyStatus.message}</span>
                          </div>
                        )}

                        <div className="flex flex-wrap items-start gap-2 pt-1">
                          <div className="flex items-center gap-1.5 text-[11px] text-stone-500">
                            <i className="ph-fill ph-shield-check text-emerald-600"></i>
                            <span>Goong Maps miễn phí <strong>30.000 req/tháng</strong>.</span>
                          </div>
                          <div className="flex items-center gap-1.5 text-[11px] text-stone-400">
                            <i className="ph-fill ph-arrows-clockwise text-blue-500"></i>
                            <span>Chưa có key? Hệ thống tự động dùng <strong>OpenStreetMap</strong> (Photon + Nominatim) miễn phí làm thay thế.</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ========================================================================= */}
          {/* TAB 2: ĐÓNG GÓI & KHO */}
          {/* ========================================================================= */}
          {activeTab === 'packaging' && (
            <div className="space-y-6 animate-[fadeIn_0.2s_ease-out]">
              <div className="bg-stone-50 border border-stone-200/80 rounded-2xl p-4 sm:p-5 flex items-center justify-between">
                <div>
                  <h2 className="text-base font-bold text-stone-900">Nguyên vật liệu đóng gói tự động</h2>
                  <p className="text-xs text-stone-500 mt-0.5">
                    Hệ thống sẽ tự động trừ kho các loại hộp giấy, túi nến, xốp nổ khi đơn hàng được tạo theo từng phương thức.
                  </p>
                </div>
                <div className="hidden sm:flex items-center gap-2 text-xs font-mono font-bold text-stone-600 bg-white px-3 py-1.5 rounded-xl border border-stone-200">
                  <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                  <span>Kho nguyên liệu: {materialsList.length} món</span>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {renderPackagingConfigCard(
                  'standard',
                  'Vận chuyển Tiêu Chuẩn',
                  'Hộp carton thường, băng dính, xốp bóng khí',
                  'inventory_2',
                  'blue'
                )}

                {renderPackagingConfigCard(
                  'express',
                  'Vận chuyển Hỏa Tốc',
                  'Hộp quà cao cấp, túi giấy vintage, diêm tặng',
                  'bolt',
                  'amber'
                )}
              </div>
            </div>
          )}

          {/* ========================================================================= */}
          {/* TAB 3: TÀI SẢN & CHI PHÍ */}
          {/* ========================================================================= */}
          {activeTab === 'finance' && (
            <div className="space-y-6 animate-[fadeIn_0.2s_ease-out]">
              {/* Sub-Tabs: Tài sản & Đồng bộ vs Chi phí hoàn */}
              <div className="flex items-center gap-2 border-b border-stone-200 pb-3">
                <button
                  onClick={() => setFinanceSubTab('funds')}
                  className={`px-4 py-2 rounded-xl text-xs font-bold transition-colors flex items-center gap-2 ${
                    financeSubTab === 'funds'
                      ? 'bg-primary text-white shadow-xs'
                      : 'bg-white text-stone-600 hover:bg-stone-100 border border-stone-200/80'
                  }`}
                >
                  <span className="material-symbols-outlined text-[18px]">account_balance</span>
                  <span>Đồng bộ số dư & Quỹ quảng cáo</span>
                </button>
                <button
                  onClick={() => setFinanceSubTab('returns')}
                  className={`px-4 py-2 rounded-xl text-xs font-bold transition-colors flex items-center gap-2 ${
                    financeSubTab === 'returns'
                      ? 'bg-primary text-white shadow-xs'
                      : 'bg-white text-stone-600 hover:bg-stone-100 border border-stone-200/80'
                  }`}
                >
                  <span className="material-symbols-outlined text-[18px]">assignment_return</span>
                  <span>Chi phí hoàn hàng theo sàn</span>
                </button>
              </div>

              {/* Sub-tab 1: Đồng bộ tài sản */}
              {financeSubTab === 'funds' && (
                <div className="space-y-6">
                  {fundSummary ? (
                    <>
                      {/* Total Fund Master Card */}
                      <div className="bg-white rounded-2xl border border-stone-200/80 shadow-xs p-6">
                        <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
                          <div className="flex items-center gap-4">
                            <div className="w-12 h-12 rounded-2xl bg-indigo-50 border border-indigo-200/70 text-indigo-700 flex items-center justify-center shrink-0 shadow-xs">
                              <span className="material-symbols-outlined text-2xl">account_balance_wallet</span>
                            </div>
                            <div>
                              <h3 className="text-base font-bold text-stone-900">Tổng tài sản chung hệ thống</h3>
                              <p className="text-xs text-stone-500 mt-0.5">
                                Số dư ghi nhận hiện tại: <strong className="text-emerald-700 font-mono text-sm">{(fundSummary.totalFundBalance || 0).toLocaleString('vi-VN')} VNĐ</strong>
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-3 w-full md:w-auto">
                            <div className="relative flex-1 md:w-56">
                              <input
                                type="number"
                                min="0"
                                step="1000"
                                placeholder="Nhập số tiền thực tế..."
                                value={syncValues['total_fund'] ?? ''}
                                onChange={(e) => setSyncValues(prev => ({ ...prev, total_fund: e.target.value }))}
                                className="w-full border border-stone-200 rounded-xl px-3.5 py-2 text-sm font-bold text-right focus:outline-none focus:border-primary pr-8 bg-stone-50 focus:bg-white transition-colors"
                              />
                              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-stone-400">đ</span>
                            </div>
                            <button
                              onClick={() => handleSyncFund('total_fund')}
                              disabled={syncingTarget === 'total_fund'}
                              className="px-4 py-2 bg-primary hover:bg-primary/90 text-white text-xs font-bold rounded-xl shadow-xs disabled:opacity-50 transition-all flex items-center gap-1.5 shrink-0"
                            >
                              {syncingTarget === 'total_fund' ? (
                                <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                              ) : (
                                <span className="material-symbols-outlined text-[18px]">sync</span>
                              )}
                              <span>Đồng bộ ngay</span>
                            </button>
                          </div>
                        </div>
                      </div>

                      <div className="bg-white rounded-2xl border border-stone-200/80 shadow-xs p-5 sm:p-6">
                        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between pb-4 mb-5 border-b border-stone-100">
                          <div>
                            <h4 className="text-sm font-bold text-stone-900 flex items-center gap-2">
                              <span className="material-symbols-outlined text-[19px] text-indigo-700">local_shipping</span>
                              Tài khoản nhận tiền COD theo đơn vị vận chuyển
                            </h4>
                            <p className="text-xs text-stone-500 mt-1 max-w-3xl leading-relaxed">
                              Áp dụng cho các nguồn ngoài POS, Shopee, TikTok và Website. Đơn có link theo dõi, thanh toán COD sẽ vào tài khoản riêng của hãng đang bật; các trường hợp còn lại vào quỹ chung.
                            </p>
                          </div>
                          {savingCarrierAccounts && (
                            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-indigo-700 shrink-0">
                              <span className="w-3.5 h-3.5 border-2 border-indigo-200 border-t-indigo-700 rounded-full animate-spin" />
                              Đang lưu
                            </span>
                          )}
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
                          {SHIPPING_CARRIERS.filter(carrier => carrier.id !== 'other').map(carrier => {
                            const enabled = carrierCodAccounts.includes(carrier.id);
                            return (
                              <button
                                key={carrier.id}
                                type="button"
                                role="switch"
                                aria-checked={enabled}
                                disabled={savingCarrierAccounts}
                                onClick={() => handleToggleCarrierCodAccount(carrier.id)}
                                className={`flex items-center justify-between gap-3 rounded-xl border p-3 text-left transition-all disabled:opacity-60 ${enabled ? 'border-indigo-300 bg-indigo-50/70 shadow-xs' : 'border-stone-200 bg-stone-50/50 hover:bg-white hover:border-stone-300'}`}
                              >
                                <span className="flex items-center gap-3 min-w-0">
                                  {carrier.logo ? (
                                    <img src={carrier.logo} alt="" className="w-8 h-8 rounded-lg object-contain bg-white border border-stone-200 p-0.5 shrink-0" />
                                  ) : (
                                    <span className="w-8 h-8 rounded-lg bg-white border border-stone-200 flex items-center justify-center shrink-0">
                                      <span className="material-symbols-outlined text-[18px]" style={{ color: carrier.color }}>local_shipping</span>
                                    </span>
                                  )}
                                  <span className="min-w-0">
                                    <span className="block text-xs font-bold text-stone-900 truncate">{carrier.name}</span>
                                    <span className="block text-[10px] text-stone-500 mt-0.5">{enabled ? 'Có tài khoản COD riêng' : 'COD về quỹ chung'}</span>
                                  </span>
                                </span>
                                <span className={`relative h-6 w-10 shrink-0 rounded-full transition-colors ${enabled ? 'bg-indigo-600' : 'bg-stone-300'}`}>
                                  <span className={`absolute top-1 h-4 w-4 rounded-full bg-white shadow transition-transform ${enabled ? 'translate-x-5' : 'translate-x-1'}`} />
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Platforms Grid */}
                      <div>
                        <h4 className="text-xs font-bold uppercase tracking-wider text-stone-500 mb-3 flex items-center gap-1.5">
                          <span className="w-1.5 h-1.5 rounded-full bg-primary"></span>
                          <span>Chi tiết quỹ các nguồn bán & COD vận chuyển</span>
                        </h4>

                        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                          {fundSummary.platformBalances.map(p => {
                            const carrierAccount = getCarrierFromFundAccount(p.platform);
                            return (
                              <div key={p.platform} className="bg-white rounded-2xl border border-stone-200/80 shadow-xs p-5 flex flex-col justify-between hover:border-stone-300 transition-colors">
                                {/* Header platform */}
                                <div className="flex items-center justify-between pb-3 border-b border-stone-100 mb-4">
                                  <div className="flex items-center gap-2">
                                    {carrierAccount?.logo ? (
                                      <img src={carrierAccount.logo} alt="" className="w-5 h-5 rounded object-contain" />
                                    ) : p.platform !== 'khác' && (
                                      <span
                                        className="w-4 h-4 bg-current inline-block opacity-80"
                                        style={{
                                          maskImage: `url(https://cdn.jsdelivr.net/npm/simple-icons@v11/icons/${p.platform}.svg)`,
                                          maskSize: 'contain', maskRepeat: 'no-repeat', maskPosition: 'center',
                                          WebkitMaskImage: `url(https://cdn.jsdelivr.net/npm/simple-icons@v11/icons/${p.platform}.svg)`,
                                          WebkitMaskSize: 'contain', WebkitMaskRepeat: 'no-repeat', WebkitMaskPosition: 'center'
                                        }}
                                      />
                                    )}
                                    <span className="text-sm font-bold text-stone-900 uppercase">{getFundAccountLabel(p.platform)}</span>
                                  </div>
                                  <span className="text-[10px] font-mono text-stone-400 bg-stone-100 px-2 py-0.5 rounded-full">{carrierAccount ? 'COD vận chuyển' : 'Kênh bán'}</span>
                                </div>

                                {/* Quỹ khả dụng */}
                                <div className="space-y-2">
                                  <div className="flex items-center justify-between text-xs">
                                    <span className="font-medium text-stone-600">Quỹ khả dụng</span>
                                    <span className="font-bold text-emerald-600 font-mono">{p.availableBalance.toLocaleString('vi-VN')}đ</span>
                                  </div>
                                  <div className="flex items-center gap-2">
                                    <div className="relative flex-1">
                                      <input
                                        type="number"
                                        min="0"
                                        step="1000"
                                        value={syncValues[p.platform] ?? ''}
                                        onChange={(e) => setSyncValues(prev => ({ ...prev, [p.platform]: e.target.value }))}
                                        className="w-full border border-stone-200 rounded-lg px-2.5 py-1.5 text-xs font-bold text-right focus:outline-none focus:border-primary pr-6 bg-stone-50"
                                      />
                                      <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] font-bold text-stone-400">đ</span>
                                    </div>
                                    <button
                                      onClick={() => handleSyncFund(p.platform)}
                                      disabled={syncingTarget === p.platform}
                                      className="px-2.5 py-1.5 bg-stone-100 hover:bg-stone-200 text-stone-700 text-xs font-bold rounded-lg transition-colors flex items-center gap-1 shrink-0"
                                    >
                                      {syncingTarget === p.platform ? <span className="w-3 h-3 border-2 border-stone-400 border-t-stone-700 rounded-full animate-spin" /> : <span className="material-symbols-outlined text-[14px]">sync</span>}
                                      <span>Lưu</span>
                                    </button>
                                  </div>
                                </div>

                              </div>
                            );
                          })}
                        </div>
                      </div>

                      <div className="bg-white rounded-2xl border border-stone-200/80 shadow-xs p-5 sm:p-6">
                        <div className="flex items-start gap-3 pb-4 mb-5 border-b border-stone-100">
                          <div className="w-10 h-10 rounded-xl bg-pink-50 text-pink-700 border border-pink-200/70 flex items-center justify-center shrink-0">
                            <span className="material-symbols-outlined text-[22px]">campaign</span>
                          </div>
                          <div>
                            <h4 className="text-sm font-bold text-stone-900">Đồng bộ chi phí quảng cáo</h4>
                            <p className="text-xs text-stone-500 mt-1 leading-relaxed">
                              Nhập số dư thực tế còn lại trên từng tài khoản quảng cáo rồi bấm Đồng bộ. Hệ thống sẽ ghi nhận phần chênh lệch vào quỹ quảng cáo.
                            </p>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                          {adBalances.map(adPlatform => (
                            <div key={adPlatform.platform} className="rounded-xl border border-stone-200/80 bg-stone-50/60 p-4 hover:bg-white hover:border-pink-200 transition-colors">
                              <div className="flex items-center justify-between gap-3 mb-4">
                                <div className="flex items-center gap-2 min-w-0">
                                  {!['website', 'other'].includes(adPlatform.platform) ? (
                                    <span
                                      className="w-4 h-4 bg-pink-700 inline-block shrink-0"
                                      style={{
                                        maskImage: `url(https://cdn.jsdelivr.net/npm/simple-icons@v11/icons/${adPlatform.platform}.svg)`,
                                        maskSize: 'contain', maskRepeat: 'no-repeat', maskPosition: 'center',
                                        WebkitMaskImage: `url(https://cdn.jsdelivr.net/npm/simple-icons@v11/icons/${adPlatform.platform}.svg)`,
                                        WebkitMaskSize: 'contain', WebkitMaskRepeat: 'no-repeat', WebkitMaskPosition: 'center'
                                      }}
                                    />
                                  ) : (
                                    <span className="material-symbols-outlined text-[18px] text-pink-700">
                                      {adPlatform.platform === 'website' ? 'language' : 'campaign'}
                                    </span>
                                  )}
                                  <span className="text-sm font-bold text-stone-900 truncate">
                                    {AD_PLATFORM_LABELS[adPlatform.platform] || adPlatform.platform}
                                  </span>
                                </div>
                                <span className="text-[10px] font-bold text-pink-700 bg-pink-50 border border-pink-100 px-2 py-0.5 rounded-full shrink-0">QUẢNG CÁO</span>
                              </div>

                              <div className="grid grid-cols-2 gap-3 mb-3 text-xs">
                                <div>
                                  <span className="block text-stone-400 mb-1">Đã chi</span>
                                  <strong className="font-mono text-stone-700">{(adPlatform.totalSpent || 0).toLocaleString('vi-VN')}đ</strong>
                                </div>
                                <div className="text-right">
                                  <span className="block text-stone-400 mb-1">Số dư hiện tại</span>
                                  <strong className="font-mono text-pink-700">{(adPlatform.balance || 0).toLocaleString('vi-VN')}đ</strong>
                                </div>
                              </div>

                              <label className="block text-[11px] font-medium text-stone-600 mb-1.5">Số dư thực tế trên nền tảng</label>
                              <div className="flex items-center gap-2">
                                <div className="relative flex-1 min-w-0">
                                  <input
                                    type="number"
                                    min="0"
                                    step="1000"
                                    value={adSyncValues[adPlatform.platform] ?? ''}
                                    onChange={(e) => setAdSyncValues(prev => ({ ...prev, [adPlatform.platform]: e.target.value }))}
                                    className="w-full border border-stone-200 rounded-lg px-2.5 py-2 text-xs font-bold text-right focus:outline-none focus:border-pink-500 pr-7 bg-white"
                                  />
                                  <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] font-bold text-stone-400">đ</span>
                                </div>
                                <button
                                  onClick={() => handleSyncAd(adPlatform.platform)}
                                  disabled={syncingAdTarget === adPlatform.platform}
                                  className="px-3 py-2 bg-pink-700 hover:bg-pink-800 text-white text-xs font-bold rounded-lg transition-colors flex items-center gap-1.5 shrink-0 disabled:opacity-60"
                                >
                                  {syncingAdTarget === adPlatform.platform ? <span className="w-3.5 h-3.5 border-2 border-white/40 border-t-white rounded-full animate-spin" /> : <span className="material-symbols-outlined text-[15px]">sync</span>}
                                  <span>Đồng bộ</span>
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    </>
                  ) : (
                    <div className="text-center py-12 text-sm text-stone-500">Đang tải thông tin quỹ...</div>
                  )}
                </div>
              )}

              {/* Sub-tab 2: Chi phí hoàn hàng */}
              {financeSubTab === 'returns' && (
                <div className="bg-white rounded-2xl border border-stone-200/80 shadow-xs p-6">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-stone-100 mb-6">
                    <div>
                      <h3 className="text-base font-bold text-stone-900">Chi phí hoàn theo nguồn đơn hàng</h3>
                      <p className="text-xs text-stone-500 mt-0.5">
                        Mức phí cố định tính thêm vào chi phí khi đơn hàng phát sinh trạng thái Hoàn trả theo từng nền tảng.
                      </p>
                    </div>

                    <button
                      onClick={handleSaveReturnCost}
                      disabled={savingReturnCost}
                      className="inline-flex items-center gap-2 px-5 py-2 bg-red-600 hover:bg-red-700 text-white text-xs font-bold rounded-xl shadow-xs disabled:opacity-60 transition-all shrink-0 self-start sm:self-auto"
                    >
                      {savingReturnCost ? (
                        <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      ) : (
                        <span className="material-symbols-outlined text-[18px]">save</span>
                      )}
                      <span>Lưu chi phí hoàn</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                    {defaultPlatforms.map(platform => (
                      <div key={platform} className="p-4 rounded-xl border border-stone-200/70 bg-stone-50/50 hover:bg-white hover:border-stone-300 transition-all">
                        <label className="text-xs font-bold text-stone-800 uppercase flex items-center gap-2 mb-2">
                          {platform !== 'khác' && (
                            <span
                              className="w-4 h-4 bg-current inline-block opacity-80"
                              style={{
                                maskImage: `url(https://cdn.jsdelivr.net/npm/simple-icons@v11/icons/${platform}.svg)`,
                                maskSize: 'contain', maskRepeat: 'no-repeat', maskPosition: 'center',
                                WebkitMaskImage: `url(https://cdn.jsdelivr.net/npm/simple-icons@v11/icons/${platform}.svg)`,
                                WebkitMaskSize: 'contain', WebkitMaskRepeat: 'no-repeat', WebkitMaskPosition: 'center'
                              }}
                            />
                          )}
                          <span>{platform}</span>
                        </label>
                        <div className="relative">
                          <input
                            type="number"
                            min="0"
                            step="1000"
                            value={returnCosts[platform]}
                            onChange={(e) => setReturnCosts(prev => ({ ...prev, [platform]: Number(e.target.value) }))}
                            className="w-full border border-stone-200 rounded-lg px-3 py-2 text-sm font-bold text-right focus:outline-none focus:border-red-500 pr-8 bg-white"
                          />
                          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-stone-400">đ</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ========================================================================= */}
          {/* TAB 4: AI & TỰ ĐỘNG HÓA */}
          {/* ========================================================================= */}
          {activeTab === 'automation' && (
            <div className="space-y-6 animate-[fadeIn_0.2s_ease-out]">
              {/* Pancake Open API reconciliation */}
              <div className="bg-white rounded-2xl border border-stone-200/80 shadow-xs p-6 sm:p-7">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 border-b border-stone-100">
                  <div className="flex items-start gap-4">
                    <div className="w-12 h-12 rounded-2xl bg-orange-50 text-[#ee4d2d] border border-orange-200/70 flex items-center justify-center shrink-0 shadow-xs">
                      <span className="material-symbols-outlined text-2xl">sync_alt</span>
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base font-bold text-stone-900">Đối soát Shopee qua Pancake</h3>
                        <span className={`text-[10.5px] font-bold px-2.5 py-0.5 rounded-full border ${pancakeConfig.configured ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : 'bg-amber-50 text-amber-800 border-amber-200'}`}>
                          {pancakeConfig.configured ? 'ĐÃ KẾT NỐI' : 'CHƯA CẤU HÌNH'}
                        </span>
                        {pancakeConfig.source !== 'none' && (
                          <span className="text-[10px] font-semibold text-stone-500">
                            {pancakeConfig.source === 'database' ? 'Lưu trong hệ thống' : 'Đang dùng từ .env'}
                          </span>
                        )}
                      </div>
                      <p className="text-xs sm:text-sm text-stone-500 mt-1 max-w-3xl leading-relaxed">
                        Khi Pancake chuyển đơn Shopee sang trạng thái <strong>Đã đối soát</strong>, hệ thống tự ghi nhận khoản thanh toán ngay qua webhook. Tác vụ đồng bộ bên dưới chạy định kỳ để bắt lại các webhook bị bỏ lỡ. Nút xác nhận thủ công trên trang đơn hàng vẫn được giữ lại. API key được mã hóa ở backend và không trả lại trình duyệt sau khi lưu.
                      </p>
                    </div>
                  </div>
                </div>

                <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-5">
                  <div className="lg:col-span-6">
                    <label className="block text-xs font-bold uppercase tracking-wider text-stone-600 mb-2">Pancake API Key</label>
                    <div className="relative">
                      <input
                        type={showPancakeKey ? 'text' : 'password'}
                        value={pancakeApiKey}
                        onChange={(event) => setPancakeApiKey(event.target.value)}
                        placeholder={pancakeConfig.hasApiKey ? 'Đã lưu — nhập key mới để thay thế' : 'Nhập API key Pancake'}
                        autoComplete="new-password"
                        className="w-full border border-stone-200 rounded-xl pl-3.5 pr-11 py-2.5 text-sm font-mono text-stone-800 bg-stone-50/60 focus:bg-white focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/10"
                      />
                      <button type="button" onClick={() => setShowPancakeKey(value => !value)} className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700" title={showPancakeKey ? 'Ẩn API key' : 'Hiện API key'}>
                        <span className="material-symbols-outlined text-[19px]">{showPancakeKey ? 'visibility_off' : 'visibility'}</span>
                      </button>
                    </div>
                    <p className="text-[11.5px] text-stone-400 mt-1.5">Để trống nếu muốn giữ key đã lưu.</p>
                  </div>

                  <div className="lg:col-span-4">
                    <label className="block text-xs font-bold uppercase tracking-wider text-stone-600 mb-2">Shop ID</label>
                    <input
                      value={pancakeConfig.shopId}
                      onChange={(event) => setPancakeConfig(current => ({ ...current, shopId: event.target.value.trim() }))}
                      placeholder="Mã cửa hàng Pancake"
                      className="w-full border border-stone-200 rounded-xl px-3.5 py-2.5 text-sm font-mono text-stone-800 bg-white focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/10"
                    />
                    {pancakeConfig.shopName && <p className="text-[11.5px] text-emerald-700 font-semibold mt-1.5">{pancakeConfig.shopName}</p>}
                  </div>

                  <div className="lg:col-span-2">
                    <label className="block text-xs font-bold uppercase tracking-wider text-stone-600 mb-2">Chu kỳ</label>
                    <select
                      value={pancakeConfig.intervalMinutes}
                      onChange={(event) => setPancakeConfig(current => ({ ...current, intervalMinutes: Number(event.target.value) }))}
                      className="w-full border border-stone-200 rounded-xl px-3 py-2.5 text-sm font-semibold text-stone-800 bg-white focus:outline-none focus:border-primary"
                    >
                      <option value={5}>5 phút</option>
                      <option value={10}>10 phút</option>
                      <option value={15}>15 phút</option>
                      <option value={30}>30 phút</option>
                      <option value={60}>60 phút</option>
                    </select>
                  </div>
                </div>

                {pancakeTestStatus && (
                  <div className={`mt-4 rounded-xl border px-4 py-3 text-xs font-semibold flex items-center gap-2 ${pancakeTestStatus.success ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-red-50 border-red-200 text-red-700'}`}>
                    <span className="material-symbols-outlined text-[18px]">{pancakeTestStatus.success ? 'check_circle' : 'error'}</span>
                    {pancakeTestStatus.message}
                  </div>
                )}

                <div className="mt-6 pt-4 border-t border-stone-100 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <button type="button" onClick={handleTestPancakeConfig} disabled={testingPancakeConfig || (!pancakeApiKey.trim() && !pancakeConfig.hasApiKey)} className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-stone-700 bg-stone-100 hover:bg-stone-200 rounded-xl transition-colors disabled:opacity-50">
                      {testingPancakeConfig ? <span className="w-3.5 h-3.5 border-2 border-stone-500 border-t-transparent rounded-full animate-spin" /> : <span className="material-symbols-outlined text-[17px]">bolt</span>}
                      Kiểm tra kết nối
                    </button>
                    {pancakeConfig.source === 'database' && (
                      <button type="button" onClick={handleDeletePancakeConfig} disabled={savingPancakeConfig} className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 rounded-xl transition-colors disabled:opacity-50">
                        <span className="material-symbols-outlined text-[17px]">delete</span>
                        Xóa cấu hình đã lưu
                      </button>
                    )}
                  </div>
                  <button type="button" onClick={handleSavePancakeConfig} disabled={savingPancakeConfig} className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#ee4d2d] hover:bg-[#d83f22] text-white text-xs font-bold rounded-xl shadow-xs disabled:opacity-60 transition-all">
                    {savingPancakeConfig ? <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : <span className="material-symbols-outlined text-[18px]">save</span>}
                    Lưu & kiểm tra Pancake
                  </button>
                </div>
              </div>

              {/* Card 1: Cấu hình AI Business Analyst (OpenAI GPT / Gemini Fallback) */}
              <div className="bg-white rounded-2xl border border-stone-200/80 shadow-xs p-6 sm:p-7">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 border-b border-stone-100">
                  <div className="flex items-start gap-4">
                    <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-700 border border-emerald-200/70 flex items-center justify-center shrink-0 shadow-xs">
                      <span className="material-symbols-outlined text-2xl">psychology</span>
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base font-bold text-stone-900">AI Business Analyst (OpenAI GPT & Gemini)</h3>
                        <span
                          className={`text-[10.5px] font-bold px-2.5 py-0.5 rounded-full border ${
                            aiActiveInfo.activeProvider === 'openai'
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                              : 'bg-blue-50 text-blue-800 border-blue-200'
                          }`}
                        >
                          {aiActiveInfo.activeProvider === 'openai'
                            ? `ĐANG DÙNG: OPENAI (${(aiActiveInfo.activeModel || 'gpt-5.4').toUpperCase()})`
                            : 'ĐANG DÙNG: GEMINI AI (MẶC ĐỊNH)'}
                        </span>
                      </div>
                      <p className="text-xs sm:text-sm text-stone-500 mt-1 max-w-3xl leading-relaxed">
                        Nhập OpenAI API Key để nâng cấp trợ lý phân tích dữ liệu kinh doanh sang model GPT mạnh nhất (<strong>GPT-5.4</strong>). Không cần cấu hình trong file <code>.env</code>. Nếu bỏ trống API Key GPT, hệ thống sẽ tự động chuyển về dùng API Gemini hiện tại.
                      </p>
                    </div>
                  </div>
                </div>

                <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-5">
                  <div className="lg:col-span-7">
                    <label className="block text-xs font-bold uppercase tracking-wider text-stone-600 mb-2">
                      OpenAI API Key (Tùy chọn · Để trống sẽ dùng Gemini mặc định)
                    </label>
                    <div className="relative">
                      <input
                        type={showOpenaiKey ? 'text' : 'password'}
                        value={openaiApiKey}
                        onChange={(e) => setOpenaiApiKey(e.target.value)}
                        placeholder="sk-proj-..."
                        className="w-full border border-stone-200 rounded-xl pl-3.5 pr-11 py-2.5 text-sm font-mono text-stone-800 bg-stone-50/60 focus:bg-white focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/10"
                      />
                      <button
                        type="button"
                        onClick={() => setShowOpenaiKey((v) => !v)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700"
                        title={showOpenaiKey ? 'Ẩn API Key' : 'Hiện API Key'}
                      >
                        <span className="material-symbols-outlined text-[19px]">
                          {showOpenaiKey ? 'visibility_off' : 'visibility'}
                        </span>
                      </button>
                    </div>
                    <p className="text-[11.5px] text-stone-400 mt-1.5">
                      Lấy key tại <code>platform.openai.com/api-keys</code>. Key được lưu bảo mật trong cơ sở dữ liệu quản trị.
                    </p>
                  </div>

                  <div className="lg:col-span-5">
                    <label className="block text-xs font-bold uppercase tracking-wider text-stone-600 mb-2">
                      Model OpenAI GPT ưu tiên
                    </label>
                    <select
                      value={openaiModel}
                      onChange={(e) => setOpenaiModel(e.target.value)}
                      className="w-full border border-stone-200 rounded-xl px-3.5 py-2.5 text-sm font-semibold text-stone-800 bg-white focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/10"
                    >
                      {GPT_MODEL_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                    <p className="text-[11.5px] text-stone-400 mt-1.5">
                      Tự động fallback thông minh nếu cấp tài khoản OpenAI chưa mở model cao nhất.
                    </p>
                  </div>
                </div>

                {aiTestStatus && (
                  <div
                    className={`mt-4 rounded-xl border px-4 py-3 text-xs font-semibold flex items-start gap-2.5 ${
                      aiTestStatus.success
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                        : 'bg-red-50 border-red-200 text-red-700'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[18px] shrink-0">
                      {aiTestStatus.success ? 'check_circle' : 'error'}
                    </span>
                    <div>
                      <div>{aiTestStatus.message}</div>
                      {aiTestStatus.reply && (
                        <div className="mt-1 font-normal text-emerald-700">Phản hồi từ GPT: "{aiTestStatus.reply}"</div>
                      )}
                    </div>
                  </div>
                )}

                <div className="mt-6 pt-4 border-t border-stone-100 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleTestAiConfig}
                      disabled={testingAiConfig || !openaiApiKey.trim()}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-stone-700 bg-stone-100 hover:bg-stone-200 rounded-xl transition-colors disabled:opacity-50"
                    >
                      {testingAiConfig ? (
                        <span className="w-3.5 h-3.5 border-2 border-stone-500 border-t-transparent rounded-full animate-spin" />
                      ) : (
                        <span className="material-symbols-outlined text-[17px]">bolt</span>
                      )}
                      <span>Kiểm tra kết nối GPT</span>
                    </button>

                    {aiActiveInfo.hasOpenaiKey && (
                      <button
                        type="button"
                        onClick={() => handleSaveAiConfig('', openaiModel)}
                        disabled={savingAiConfig}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-amber-700 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-xl transition-colors disabled:opacity-50"
                      >
                        <span className="material-symbols-outlined text-[17px]">restart_alt</span>
                        <span>Xóa Key & Dùng Gemini mặc định</span>
                      </button>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => handleSaveAiConfig(openaiApiKey, openaiModel)}
                    disabled={savingAiConfig}
                    className="inline-flex items-center gap-2 px-5 py-2.5 bg-primary hover:bg-primary/90 text-white text-xs font-bold rounded-xl shadow-xs disabled:opacity-60 transition-all"
                  >
                    {savingAiConfig ? (
                      <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    ) : (
                      <span className="material-symbols-outlined text-[18px]">save</span>
                    )}
                    <span>Lưu cấu hình AI</span>
                  </button>
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-stone-200/80 shadow-xs p-6 sm:p-7">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5">
                  <div className="flex items-start gap-4">
                    <div className="w-12 h-12 rounded-2xl bg-purple-50 text-purple-700 border border-purple-200/70 flex items-center justify-center shrink-0 shadow-xs">
                      <span className="material-symbols-outlined text-2xl">precision_manufacturing</span>
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-base font-bold text-stone-900">Tự động duyệt phiếu nhập kho</h3>
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${autoConfirmImport ? 'bg-emerald-100 text-emerald-800' : 'bg-stone-100 text-stone-500'}`}>
                          {autoConfirmImport ? 'ĐANG BẬT' : 'ĐANG TẮT'}
                        </span>
                      </div>
                      <p className="text-xs sm:text-sm text-stone-500 mt-1 max-w-2xl leading-relaxed">
                        Hệ thống sẽ tự động chuyển trạng thái phiếu nhập thành "Hoàn thành" và cộng dồn số lượng vào kho ngay khi trong phiếu có bất kỳ nguyên vật liệu nào đang bị hết hàng (tồn kho = 0).
                      </p>
                    </div>
                  </div>

                  {/* Toggle Switch */}
                  <div className="self-end sm:self-auto shrink-0">
                    <button
                      disabled={savingAutoConfirm}
                      onClick={handleToggleAutoConfirm}
                      className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${autoConfirmImport ? 'bg-primary' : 'bg-stone-300'} ${savingAutoConfirm ? 'opacity-50 cursor-not-allowed' : ''}`}
                    >
                      <span
                        className={`pointer-events-none inline-block h-6 w-6 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${autoConfirmImport ? 'translate-x-5' : 'translate-x-0'}`}
                      />
                    </button>
                  </div>
                </div>

                {/* Automation Flow Visual */}
                <div className="mt-8 pt-6 border-t border-stone-100">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-stone-500 block mb-3">
                    Luồng kích hoạt tự động (Workflow)
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                    <div className="p-3.5 rounded-xl bg-stone-50 border border-stone-200/70 flex items-center gap-3">
                      <span className="w-6 h-6 rounded-full bg-stone-200 text-stone-700 font-bold flex items-center justify-center shrink-0 text-xs">1</span>
                      <span className="text-stone-700">Tạo phiếu nhập có nguyên liệu tồn = 0</span>
                    </div>
                    <div className="p-3.5 rounded-xl bg-stone-50 border border-stone-200/70 flex items-center gap-3">
                      <span className="w-6 h-6 rounded-full bg-purple-100 text-purple-700 font-bold flex items-center justify-center shrink-0 text-xs">2</span>
                      <span className="text-stone-700">Hệ thống kích hoạt duyệt tự động</span>
                    </div>
                    <div className="p-3.5 rounded-xl bg-stone-50 border border-stone-200/70 flex items-center gap-3">
                      <span className="w-6 h-6 rounded-full bg-emerald-100 text-emerald-700 font-bold flex items-center justify-center shrink-0 text-xs">3</span>
                      <span className="text-stone-700">Cập nhật số tồn kho tức thì</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </Layout>
  );
}
