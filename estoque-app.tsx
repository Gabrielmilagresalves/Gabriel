import { useState, useEffect, useMemo, useRef } from "react";
import {
  Package, ShoppingCart, CalendarClock, Tag, Plus, Minus, Trash2, X, Search,
  TrendingUp, TrendingDown, AlertTriangle, Check, Settings, Image as ImageIcon,
  Users, Wallet, Phone, Truck, Store, ChevronDown, Receipt,
} from "lucide-react";

const FONT_LINK_ID = "estoque-app-fonts";

function useFonts() {
  useEffect(() => {
    if (document.getElementById(FONT_LINK_ID)) return;
    const link = document.createElement("link");
    link.id = FONT_LINK_ID;
    link.rel = "stylesheet";
    link.href = "https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@500;600;700;800&family=Inter:wght@400;500;600&family=JetBrains+Mono:wght@500;600&display=swap";
    document.head.appendChild(link);
  }, []);
}

const uid = () => Math.random().toString(36).slice(2, 10);

const fmtBRL = (n) =>
  (Number(n) || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

const todayISO = () => new Date().toISOString().slice(0, 10);

const fmtDate = (iso) => {
  if (!iso) return "";
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
};

const daysUntil = (iso) => {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const target = new Date(iso + "T00:00:00");
  return Math.round((target - today) / 86400000);
};

const isSameMonth = (iso, ref) => iso && ref && iso.slice(0, 7) === ref.slice(0, 7);

const PAYMENTS = [
  { id: "dinheiro", label: "Dinheiro" },
  { id: "cartao", label: "Cartão" },
  { id: "mumbuca", label: "Mumbuca" },
  { id: "pix", label: "Pix" },
];

const FULFILLMENTS = [
  { id: "retirada", label: "Retirada" },
  { id: "entrega", label: "Entrega" },
];

const STORAGE_KEY = "estoque-app-data";

const emptyState = {
  products: [],
  clients: [],
  sales: [],
  expenses: [],
  store: { name: "Alves Personalizados", logo: null },
};

function readImageAsDataURL(file, maxSize = 240) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Falha ao ler imagem"));
    reader.onload = () => {
      const img = new window.Image();
      img.onload = () => {
        const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
        const w = Math.round(img.width * scale);
        const h = Math.round(img.height * scale);
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL("image/png", 0.9));
      };
      img.onerror = () => reject(new Error("Imagem inválida"));
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

export default function EstoqueApp() {
  useFonts();
  const [data, setData] = useState(emptyState);
  const [loaded, setLoaded] = useState(false);
  const [tab, setTab] = useState("vendas");
  const [toast, setToast] = useState(null);
  const [showSettings, setShowSettings] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const res = await window.storage.get(STORAGE_KEY, false);
        if (res && res.value) {
          const parsed = JSON.parse(res.value);
          let migrated = { ...emptyState, ...parsed, store: { ...emptyState.store, ...(parsed.store || {}) } };
          // Migrate legacy standalone reservations into the unified sales list
          if (Array.isArray(parsed.reservations) && parsed.reservations.length) {
            const migratedSales = parsed.reservations.map((r) => ({
              id: r.id,
              productId: r.productId,
              productName: r.productName,
              qty: r.qty,
              unitPrice: r.unitPrice,
              total: r.unitPrice * r.qty,
              clientId: null,
              clientName: r.customer || "",
              clientPhone: "",
              payment: null,
              fulfillment: "retirada",
              deliveryDate: r.deliveryDate,
              status: "pendente",
              date: r.createdAt || new Date().toISOString(),
            }));
            migrated = { ...migrated, sales: [...migratedSales, ...migrated.sales] };
          }
          delete migrated.reservations;
          setData(migrated);
        }
      } catch (e) {
        // no data yet
      } finally {
        setLoaded(true);
      }
    })();
  }, []);

  const persist = async (next) => {
    setData(next);
    try {
      await window.storage.set(STORAGE_KEY, JSON.stringify(next), false);
    } catch (e) {
      showToast("Não foi possível salvar. Tente novamente.", "erro");
    }
  };

  const showToast = (msg, kind = "ok") => {
    setToast({ msg, kind, id: uid() });
    setTimeout(() => setToast((t) => (t && t.msg === msg ? null : t)), 2400);
  };

  // ---- Store branding ----
  const updateStore = (patch) => {
    persist({ ...data, store: { ...data.store, ...patch } });
    showToast("Loja atualizada");
  };

  // ---- Product actions ----
  const addProduct = (product) => {
    persist({ ...data, products: [...data.products, { id: uid(), ...product, createdAt: new Date().toISOString() }] });
    showToast("Produto cadastrado");
  };

  const updateProduct = (id, patch) => {
    persist({ ...data, products: data.products.map((p) => (p.id === id ? { ...p, ...patch } : p)) });
    showToast("Produto atualizado");
  };

  const deleteProduct = (id) => {
    persist({ ...data, products: data.products.filter((p) => p.id !== id) });
    showToast("Produto removido");
  };

  const adjustStock = (id, delta) => {
    persist({
      ...data,
      products: data.products.map((p) =>
        p.id === id ? { ...p, stock: Math.max(0, (p.stock || 0) + delta) } : p
      ),
    });
  };

  // ---- Client actions ----
  const addClient = (client) => {
    const c = { id: uid(), ...client, createdAt: new Date().toISOString() };
    persist({ ...data, clients: [...data.clients, c] });
    return c;
  };

  const updateClient = (id, patch) => {
    persist({ ...data, clients: data.clients.map((c) => (c.id === id ? { ...c, ...patch } : c)) });
    showToast("Cliente atualizado");
  };

  const deleteClient = (id) => {
    persist({ ...data, clients: data.clients.filter((c) => c.id !== id) });
    showToast("Cliente removido");
  };

  // ---- Sale actions ----
  const registerSale = ({ productId, qty, payment, fulfillment, deliveryDate, clientId, newClient }) => {
    const product = data.products.find((p) => p.id === productId);
    if (!product || qty <= 0 || qty > product.stock) return;

    let workingData = data;
    let finalClientId = clientId || null;
    let clientName = "";
    let clientPhone = "";

    if (newClient && newClient.name.trim()) {
      const c = { id: uid(), name: newClient.name.trim(), phone: newClient.phone.trim(), createdAt: new Date().toISOString() };
      workingData = { ...workingData, clients: [...workingData.clients, c] };
      finalClientId = c.id;
      clientName = c.name;
      clientPhone = c.phone;
    } else if (clientId) {
      const c = data.clients.find((x) => x.id === clientId);
      if (c) {
        clientName = c.name;
        clientPhone = c.phone;
      }
    }

    const status = deliveryDate && deliveryDate > todayISO() ? "pendente" : "concluida";

    const sale = {
      id: uid(),
      productId,
      productName: product.name,
      qty,
      unitPrice: product.price,
      total: product.price * qty,
      clientId: finalClientId,
      clientName,
      clientPhone,
      payment,
      fulfillment,
      deliveryDate: deliveryDate || todayISO(),
      status,
      date: new Date().toISOString(),
    };

    const next = {
      ...workingData,
      products: workingData.products.map((p) => (p.id === productId ? { ...p, stock: p.stock - qty } : p)),
      sales: [sale, ...workingData.sales],
    };
    persist(next);
    showToast("Venda registrada");
  };

  const markSaleStatus = (id, status) => {
    persist({ ...data, sales: data.sales.map((s) => (s.id === id ? { ...s, status } : s)) });
    showToast(status === "concluida" ? "Venda concluída" : "Venda reaberta");
  };

  const deleteSale = (id) => {
    const sale = data.sales.find((s) => s.id === id);
    if (!sale) return;
    persist({
      ...data,
      sales: data.sales.filter((s) => s.id !== id),
      products: data.products.map((p) =>
        p.id === sale.productId ? { ...p, stock: p.stock + sale.qty } : p
      ),
    });
    showToast("Venda estornada");
  };

  // ---- Expense actions ----
  const addExpense = (expense) => {
    persist({ ...data, expenses: [{ id: uid(), ...expense }, ...data.expenses] });
    showToast("Despesa registrada");
  };

  const deleteExpense = (id) => {
    persist({ ...data, expenses: data.expenses.filter((e) => e.id !== id) });
    showToast("Despesa removida");
  };

  if (!loaded) {
    return (
      <div style={{ fontFamily: "Inter, sans-serif" }} className="h-full min-h-screen flex items-center justify-center bg-[#F5F4F1] text-[#1C2333]">
        Carregando...
      </div>
    );
  }

  return (
    <div
      style={{ fontFamily: "Inter, sans-serif" }}
      className="min-h-screen bg-[#F5F4F1] text-[#1C2333] flex flex-col max-w-md mx-auto relative"
    >
      <style>{`
        .font-display { font-family: 'Barlow Condensed', sans-serif; }
        .font-mono-tag { font-family: 'JetBrains Mono', monospace; }
        .tag-hole {
          width: 10px; height: 10px; border-radius: 9999px;
          background: #F5F4F1; border: 2px solid #1C2333;
          position: absolute; left: -5px; top: 50%; transform: translateY(-50%);
        }
        @media (prefers-reduced-motion: no-preference) {
          .fade-in { animation: fadeIn 0.2s ease-out; }
        }
        @keyframes fadeIn { from { opacity: 0; transform: translateY(4px);} to { opacity: 1; transform: translateY(0);} }
        .chip { transition: background 0.15s, color 0.15s, border-color 0.15s; }
      `}</style>

      <Header tab={tab} store={data.store} onOpenSettings={() => setShowSettings(true)} />

      <main className="flex-1 overflow-y-auto pb-24 px-4 pt-4">
        {tab === "vendas" && (
          <VendasTab
            products={data.products}
            clients={data.clients}
            sales={data.sales}
            onSale={registerSale}
            onDelete={deleteSale}
            onMarkStatus={markSaleStatus}
          />
        )}
        {tab === "estoque" && (
          <EstoqueTab
            products={data.products}
            onAdjust={adjustStock}
            onAdd={addProduct}
            onUpdate={updateProduct}
            onDelete={deleteProduct}
          />
        )}
        {tab === "clientes" && (
          <ClientesTab clients={data.clients} sales={data.sales} onAdd={addClient} onUpdate={updateClient} onDelete={deleteClient} />
        )}
        {tab === "financeiro" && (
          <FinanceiroTab sales={data.sales} expenses={data.expenses} onAddExpense={addExpense} onDeleteExpense={deleteExpense} />
        )}
      </main>

      <BottomNav tab={tab} setTab={setTab} />

      {showSettings && (
        <SettingsModal store={data.store} onClose={() => setShowSettings(false)} onSave={updateStore} />
      )}

      {toast && (
        <div
          className="fixed bottom-24 left-1/2 -translate-x-1/2 max-w-[90%] px-4 py-2.5 rounded-lg shadow-lg text-sm font-medium fade-in z-50"
          style={{
            background: toast.kind === "erro" ? "#C0483A" : "#1C2333",
            color: "#F5F4F1",
          }}
        >
          {toast.msg}
        </div>
      )}
    </div>
  );
}

function Header({ tab, store, onOpenSettings }) {
  const titles = {
    vendas: ["Vendas", "Registro e histórico"],
    estoque: ["Estoque", "Produtos e níveis"],
    clientes: ["Clientes", "Cadastro e contato"],
    financeiro: ["Financeiro", "Caixa e despesas"],
  };
  const [title, subtitle] = titles[tab];
  return (
    <header className="bg-[#1C2333] text-[#F5F4F1] px-5 pt-6 pb-5 sticky top-0 z-10">
      <div className="flex items-center justify-between">
        <button onClick={onOpenSettings} className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 rounded bg-[#D98E2B] flex items-center justify-center overflow-hidden shrink-0">
            {store?.logo ? (
              <img src={store.logo} alt="" className="w-full h-full object-cover" />
            ) : (
              <Tag size={16} strokeWidth={2.5} className="text-[#1C2333]" />
            )}
          </div>
          <span className="font-display text-xs tracking-[0.2em] uppercase text-[#D98E2B] font-semibold truncate">
            {store?.name || "Minha Loja"}
          </span>
        </button>
        <button
          onClick={onOpenSettings}
          className="w-8 h-8 rounded-full flex items-center justify-center text-[#9CA3AF] shrink-0"
          aria-label="Configurações da loja"
        >
          <Settings size={17} />
        </button>
      </div>
      <h1 className="font-display text-3xl font-bold mt-2 leading-none">{title}</h1>
      <p className="text-[#9CA3AF] text-sm mt-0.5">{subtitle}</p>
    </header>
  );
}

function SettingsModal({ store, onClose, onSave }) {
  const [name, setName] = useState(store?.name || "");
  const [logo, setLogo] = useState(store?.logo || null);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef(null);

  const handleFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    try {
      const dataUrl = await readImageAsDataURL(file);
      setLogo(dataUrl);
    } catch (err) {
      // ignore
    } finally {
      setBusy(false);
    }
  };

  const valid = name.trim().length > 0;

  return (
    <ModalSheet onClose={onClose} title="Identificação da loja">
      <div className="flex flex-col gap-4">
        <div className="flex items-center gap-3">
          <button
            onClick={() => fileRef.current?.click()}
            className="w-16 h-16 rounded-lg bg-[#EEEDE8] border border-[#E5E3DD] flex items-center justify-center overflow-hidden shrink-0"
          >
            {logo ? (
              <img src={logo} alt="Logo da loja" className="w-full h-full object-cover" />
            ) : (
              <ImageIcon size={20} className="text-[#9CA3AF]" />
            )}
          </button>
          <div className="flex flex-col gap-1.5">
            <button
              onClick={() => fileRef.current?.click()}
              className="text-xs font-semibold px-3 py-2 rounded-md bg-[#1C2333] text-white"
            >
              {busy ? "Carregando..." : logo ? "Trocar logo" : "Enviar logo"}
            </button>
            {logo && (
              <button onClick={() => setLogo(null)} className="text-xs text-[#C0483A] font-medium text-left">
                Remover logo
              </button>
            )}
          </div>
          <input ref={fileRef} type="file" accept="image/*" onChange={handleFile} className="hidden" />
        </div>

        <Field label="Nome da loja">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ex.: Alves Personalizados"
            className="w-full px-3 py-2.5 rounded-lg border border-[#E5E3DD] text-sm outline-none focus:border-[#D98E2B]"
          />
        </Field>

        <button
          disabled={!valid}
          onClick={() => {
            onSave({ name: name.trim(), logo });
            onClose();
          }}
          className="mt-1 w-full py-3 rounded-lg bg-[#1C2333] text-white text-sm font-semibold disabled:opacity-40"
        >
          Salvar identificação
        </button>
      </div>
    </ModalSheet>
  );
}

function BottomNav({ tab, setTab }) {
  const items = [
    { id: "vendas", label: "Vendas", icon: ShoppingCart },
    { id: "estoque", label: "Estoque", icon: Package },
    { id: "clientes", label: "Clientes", icon: Users },
    { id: "financeiro", label: "Financeiro", icon: Wallet },
  ];
  return (
    <nav className="fixed bottom-0 left-0 right-0 max-w-md mx-auto bg-white border-t border-[#E5E3DD] flex z-20">
      {items.map(({ id, label, icon: Icon }) => {
        const active = tab === id;
        return (
          <button
            key={id}
            onClick={() => setTab(id)}
            className="flex-1 flex flex-col items-center gap-1 py-3 transition-colors"
            style={{ color: active ? "#D98E2B" : "#9CA3AF" }}
          >
            <Icon size={20} strokeWidth={active ? 2.5 : 2} />
            <span className="text-[11px] font-medium">{label}</span>
          </button>
        );
      })}
    </nav>
  );
}

// ---------------- VENDAS ----------------
function VendasTab({ products, clients, sales, onSale, onDelete, onMarkStatus }) {
  const [showForm, setShowForm] = useState(false);
  const [filter, setFilter] = useState("todas");

  const todayTotal = useMemo(() => {
    const today = new Date().toDateString();
    return sales.filter((s) => new Date(s.date).toDateString() === today).reduce((sum, s) => sum + s.total, 0);
  }, [sales]);

  const pendingCount = sales.filter((s) => s.status === "pendente").length;

  const filtered = sales.filter((s) => {
    if (filter === "pendentes") return s.status === "pendente";
    if (filter === "concluidas") return s.status === "concluida";
    return true;
  });

  return (
    <div className="fade-in flex flex-col gap-4">
      <div className="bg-[#1C2333] rounded-lg p-4 text-[#F5F4F1] flex items-center justify-between">
        <div>
          <p className="text-[11px] text-[#9CA3AF] uppercase tracking-wide">Vendido hoje</p>
          <p className="font-display text-2xl font-bold">{fmtBRL(todayTotal)}</p>
        </div>
        <button
          onClick={() => setShowForm(true)}
          disabled={products.length === 0}
          className="px-4 py-2.5 rounded-lg bg-[#D98E2B] text-[#1C2333] text-sm font-semibold flex items-center gap-1.5 disabled:opacity-40"
        >
          <Plus size={16} /> Nova venda
        </button>
      </div>
      {products.length === 0 && (
        <p className="text-xs text-[#9CA3AF] -mt-2">Cadastre um produto no Estoque antes de vender.</p>
      )}

      <div className="flex gap-1.5">
        {[
          { id: "todas", label: "Todas" },
          { id: "pendentes", label: `Pendentes${pendingCount ? ` (${pendingCount})` : ""}` },
          { id: "concluidas", label: "Concluídas" },
        ].map((f) => (
          <button
            key={f.id}
            onClick={() => setFilter(f.id)}
            className="chip px-3 py-1.5 rounded-full text-xs font-medium border"
            style={{
              background: filter === f.id ? "#1C2333" : "white",
              color: filter === f.id ? "#F5F4F1" : "#6B7280",
              borderColor: filter === f.id ? "#1C2333" : "#E5E3DD",
            }}
          >
            {f.label}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <EmptyState icon={ShoppingCart} title="Nenhuma venda aqui" subtitle="Registre uma venda tocando no botão acima." />
      ) : (
        <div className="flex flex-col gap-2.5">
          {filtered.map((s) => (
            <SaleCard key={s.id} sale={s} onDelete={() => onDelete(s.id)} onMarkStatus={onMarkStatus} />
          ))}
        </div>
      )}

      {showForm && (
        <SaleFormModal
          products={products}
          clients={clients}
          onClose={() => setShowForm(false)}
          onSave={(v) => {
            onSale(v);
            setShowForm(false);
          }}
        />
      )}
    </div>
  );
}

function SaleCard({ sale, onDelete, onMarkStatus }) {
  const pending = sale.status === "pendente";
  const d = daysUntil(sale.deliveryDate);
  const paymentLabel = PAYMENTS.find((p) => p.id === sale.payment)?.label;
  return (
    <div className="relative bg-white rounded-lg border border-[#E5E3DD] pl-5 pr-3.5 py-3.5">
      <span className="tag-hole" />
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-medium text-sm truncate">{sale.productName}</p>
          <p className="text-xs text-[#6B7280] mt-0.5 truncate">
            {sale.qty}x{sale.clientName ? ` · ${sale.clientName}` : ""}
          </p>
        </div>
        <span className="font-mono-tag text-sm font-semibold text-[#3A7D5C] shrink-0">{fmtBRL(sale.total)}</span>
      </div>

      <div className="flex flex-wrap items-center gap-1.5 mt-2.5">
        {paymentLabel && (
          <span className="text-[10px] font-semibold px-2 py-1 rounded-md bg-[#EEEDE8] text-[#6B7280]">{paymentLabel}</span>
        )}
        <span className="text-[10px] font-semibold px-2 py-1 rounded-md bg-[#EEEDE8] text-[#6B7280] flex items-center gap-1">
          <Truck size={11} /> {FULFILLMENTS.find((f) => f.id === sale.fulfillment)?.label || "Retirada"}
        </span>
        <span
          className="text-[10px] font-semibold px-2 py-1 rounded-md"
          style={{ background: pending ? "#FCEFDB" : "#EAF3EE", color: pending ? "#B4761F" : "#3A7D5C" }}
        >
          {fmtDate(sale.deliveryDate)} {pending ? (d < 0 ? "· atrasada" : d === 0 ? "· hoje" : `· em ${d}d`) : "· concluída"}
        </span>
      </div>

      <div className="flex items-center justify-end gap-2 mt-3">
        <button onClick={onDelete} className="text-xs text-[#9CA3AF] font-medium px-2 py-1 flex items-center gap-1">
          <Trash2 size={13} /> Estornar
        </button>
        {pending ? (
          <button
            onClick={() => onMarkStatus(sale.id, "concluida")}
            className="text-xs text-white font-semibold px-3 py-1.5 rounded-md bg-[#3A7D5C] flex items-center gap-1"
          >
            <Check size={13} /> Concluir
          </button>
        ) : (
          <button
            onClick={() => onMarkStatus(sale.id, "pendente")}
            className="text-xs text-[#6B7280] font-medium px-3 py-1.5 rounded-md border border-[#E5E3DD]"
          >
            Reabrir
          </button>
        )}
      </div>
    </div>
  );
}

function SaleFormModal({ products, clients, onClose, onSave }) {
  const [productId, setProductId] = useState(products[0]?.id || "");
  const [qty, setQty] = useState("1");
  const [payment, setPayment] = useState("dinheiro");
  const [fulfillment, setFulfillment] = useState("retirada");
  const [deliveryDate, setDeliveryDate] = useState(todayISO());
  const [clientMode, setClientMode] = useState("nenhum"); // nenhum | existente | novo
  const [clientId, setClientId] = useState(clients[0]?.id || "");
  const [newName, setNewName] = useState("");
  const [newPhone, setNewPhone] = useState("");

  const product = products.find((p) => p.id === productId);
  const q = Number(qty) || 0;
  const validBase = product && q > 0 && q <= product.stock && payment && fulfillment && deliveryDate;
  const validClient = clientMode !== "novo" || newName.trim().length > 0;
  const valid = validBase && validClient;

  const submit = () => {
    onSave({
      productId,
      qty: q,
      payment,
      fulfillment,
      deliveryDate,
      clientId: clientMode === "existente" ? clientId : null,
      newClient: clientMode === "novo" ? { name: newName, phone: newPhone } : null,
    });
  };

  return (
    <ModalSheet onClose={onClose} title="Nova venda">
      <div className="flex flex-col gap-3">
        <Field label="Produto">
          <select
            value={productId}
            onChange={(e) => setProductId(e.target.value)}
            className="w-full px-3 py-2.5 rounded-lg border border-[#E5E3DD] text-sm outline-none bg-white"
          >
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.stock} disp.)
              </option>
            ))}
          </select>
        </Field>

        <Field label="Quantidade">
          <input
            type="number"
            inputMode="numeric"
            min="1"
            value={qty}
            onChange={(e) => setQty(e.target.value)}
            className="w-full px-3 py-2.5 rounded-lg border border-[#E5E3DD] text-sm outline-none focus:border-[#D98E2B] font-mono-tag"
          />
        </Field>
        {product && q > product.stock && <p className="text-xs text-[#C0483A]">Apenas {product.stock} em estoque.</p>}

        <Field label="Forma de pagamento">
          <div className="flex flex-wrap gap-1.5">
            {PAYMENTS.map((p) => (
              <ChipButton key={p.id} active={payment === p.id} onClick={() => setPayment(p.id)}>
                {p.label}
              </ChipButton>
            ))}
          </div>
        </Field>

        <Field label="Retirada ou entrega">
          <div className="flex gap-1.5">
            {FULFILLMENTS.map((f) => (
              <ChipButton key={f.id} active={fulfillment === f.id} onClick={() => setFulfillment(f.id)}>
                {f.label}
              </ChipButton>
            ))}
          </div>
        </Field>

        <Field label="Data de entrega/retirada">
          <input
            type="date"
            value={deliveryDate}
            onChange={(e) => setDeliveryDate(e.target.value)}
            className="w-full px-3 py-2.5 rounded-lg border border-[#E5E3DD] text-sm outline-none focus:border-[#D98E2B]"
          />
        </Field>

        <Field label="Cliente">
          <div className="flex gap-1.5 mb-2">
            <ChipButton active={clientMode === "nenhum"} onClick={() => setClientMode("nenhum")}>Sem cliente</ChipButton>
            <ChipButton active={clientMode === "existente"} onClick={() => setClientMode("existente")} disabled={clients.length === 0}>
              Já cadastrado
            </ChipButton>
            <ChipButton active={clientMode === "novo"} onClick={() => setClientMode("novo")}>+ Novo</ChipButton>
          </div>

          {clientMode === "existente" && (
            <select
              value={clientId}
              onChange={(e) => setClientId(e.target.value)}
              className="w-full px-3 py-2.5 rounded-lg border border-[#E5E3DD] text-sm outline-none bg-white"
            >
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}{c.phone ? ` · ${c.phone}` : ""}
                </option>
              ))}
            </select>
          )}

          {clientMode === "novo" && (
            <div className="flex flex-col gap-2">
              <input
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Nome do cliente"
                className="w-full px-3 py-2.5 rounded-lg border border-[#E5E3DD] text-sm outline-none focus:border-[#D98E2B]"
              />
              <input
                value={newPhone}
                onChange={(e) => setNewPhone(e.target.value)}
                placeholder="Telefone (opcional)"
                inputMode="tel"
                className="w-full px-3 py-2.5 rounded-lg border border-[#E5E3DD] text-sm outline-none focus:border-[#D98E2B]"
              />
            </div>
          )}
        </Field>

        {product && (
          <div className="flex items-center justify-between px-1 pt-1">
            <span className="text-sm text-[#6B7280]">Total</span>
            <span className="font-mono-tag font-semibold text-lg">{fmtBRL(product.price * q)}</span>
          </div>
        )}

        <button
          disabled={!valid}
          onClick={submit}
          className="mt-1 w-full py-3 rounded-lg bg-[#1C2333] text-white text-sm font-semibold disabled:opacity-40"
        >
          Confirmar venda
        </button>
      </div>
    </ModalSheet>
  );
}

// ---------------- ESTOQUE ----------------
function EstoqueTab({ products, onAdjust, onAdd, onUpdate, onDelete }) {
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState(null);
  const [query, setQuery] = useState("");

  const totalValue = useMemo(() => products.reduce((sum, p) => sum + p.price * p.stock, 0), [products]);
  const lowStock = products.filter((p) => p.stock <= (p.minStock ?? 3));
  const filtered = products.filter((p) => p.name.toLowerCase().includes(query.toLowerCase()));
  const sorted = [...filtered].sort((a, b) => a.stock - b.stock);

  return (
    <div className="fade-in flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-2.5">
        <StatCard label="Valor em estoque" value={fmtBRL(totalValue)} icon={TrendingUp} accent="#3A7D5C" />
        <StatCard label="Para repor" value={lowStock.length} icon={AlertTriangle} accent="#C0483A" />
      </div>

      <div className="flex gap-2">
        <div className="flex-1 flex items-center gap-2 bg-white rounded-lg px-3 border border-[#E5E3DD]">
          <Search size={16} className="text-[#9CA3AF]" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar produto..."
            className="flex-1 py-2.5 text-sm bg-transparent outline-none placeholder:text-[#9CA3AF]"
          />
        </div>
        <button
          onClick={() => {
            setEditing(null);
            setShowForm(true);
          }}
          className="w-11 h-11 rounded-lg bg-[#1C2333] text-white flex items-center justify-center shrink-0"
        >
          <Plus size={20} />
        </button>
      </div>

      {sorted.length === 0 ? (
        <EmptyState
          icon={Package}
          title={products.length === 0 ? "Nenhum produto cadastrado" : "Nada encontrado"}
          subtitle={products.length === 0 ? "Cadastre o nome, preço e quantidade do produto." : "Tente outro termo de busca."}
        />
      ) : (
        <div className="flex flex-col gap-2.5">
          {sorted.map((p) => {
            const min = p.minStock ?? 3;
            const low = p.stock <= min;
            return (
              <div key={p.id} className="relative bg-white rounded-lg border border-[#E5E3DD] pl-5 pr-3 py-3.5">
                <span className="tag-hole" />
                <div className="flex items-center justify-between gap-2">
                  <button
                    onClick={() => {
                      setEditing(p);
                      setShowForm(true);
                    }}
                    className="min-w-0 flex-1 text-left"
                  >
                    <p className="font-medium text-sm truncate">{p.name}</p>
                    <div className="flex items-center gap-1.5 mt-1">
                      <span className="font-mono-tag text-xs text-[#6B7280]">{p.stock} un.</span>
                      <span className="font-mono-tag text-xs font-semibold text-[#D98E2B]">{fmtBRL(p.price)}</span>
                      {low && (
                        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[#FBEAE7] text-[#C0483A]">
                          repor (mín. {min})
                        </span>
                      )}
                    </div>
                  </button>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      onClick={() => onAdjust(p.id, -1)}
                      disabled={p.stock === 0}
                      className="w-7 h-7 rounded-md border border-[#E5E3DD] flex items-center justify-center disabled:opacity-30"
                    >
                      <Minus size={13} />
                    </button>
                    <button
                      onClick={() => onAdjust(p.id, 1)}
                      className="w-7 h-7 rounded-md border border-[#E5E3DD] flex items-center justify-center"
                    >
                      <Plus size={13} />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {showForm && (
        <ProductFormModal
          initial={editing}
          onClose={() => setShowForm(false)}
          onSave={(vals) => {
            if (editing) onUpdate(editing.id, vals);
            else onAdd(vals);
            setShowForm(false);
          }}
          onDelete={
            editing
              ? () => {
                  onDelete(editing.id);
                  setShowForm(false);
                }
              : null
          }
        />
      )}
    </div>
  );
}

function StatCard({ label, value, icon: Icon, accent }) {
  return (
    <div className="bg-white rounded-lg border border-[#E5E3DD] p-3.5">
      <div className="flex items-center gap-1.5 mb-1.5" style={{ color: accent }}>
        <Icon size={14} strokeWidth={2.5} />
      </div>
      <p className="font-display text-2xl font-bold leading-none">{value}</p>
      <p className="text-[11px] text-[#6B7280] mt-1">{label}</p>
    </div>
  );
}

function ProductFormModal({ initial, onClose, onSave, onDelete }) {
  const [name, setName] = useState(initial?.name || "");
  const [price, setPrice] = useState(initial?.price?.toString() || "");
  const [stock, setStock] = useState(initial?.stock?.toString() || "0");
  const [minStock, setMinStock] = useState((initial?.minStock ?? 3).toString());

  const valid = name.trim().length > 0 && Number(price) >= 0 && Number(stock) >= 0 && Number(minStock) >= 0;

  return (
    <ModalSheet onClose={onClose} title={initial ? "Editar produto" : "Novo produto"}>
      <div className="flex flex-col gap-3">
        <Field label="Nome do produto">
          <input
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ex.: Camiseta branca P"
            className="w-full px-3 py-2.5 rounded-lg border border-[#E5E3DD] text-sm outline-none focus:border-[#D98E2B]"
          />
        </Field>
        <Field label="Preço (R$)">
          <input
            type="number"
            inputMode="decimal"
            min="0"
            step="0.01"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            placeholder="0,00"
            className="w-full px-3 py-2.5 rounded-lg border border-[#E5E3DD] text-sm outline-none focus:border-[#D98E2B] font-mono-tag"
          />
        </Field>
        <Field label={initial ? "Estoque atual" : "Estoque inicial"}>
          <input
            type="number"
            inputMode="numeric"
            min="0"
            value={stock}
            onChange={(e) => setStock(e.target.value)}
            className="w-full px-3 py-2.5 rounded-lg border border-[#E5E3DD] text-sm outline-none focus:border-[#D98E2B] font-mono-tag"
          />
        </Field>
        <Field label="Avisar quando restar (estoque mínimo)">
          <input
            type="number"
            inputMode="numeric"
            min="0"
            value={minStock}
            onChange={(e) => setMinStock(e.target.value)}
            className="w-full px-3 py-2.5 rounded-lg border border-[#E5E3DD] text-sm outline-none focus:border-[#D98E2B] font-mono-tag"
          />
        </Field>

        <button
          disabled={!valid}
          onClick={() => onSave({ name: name.trim(), price: Number(price), stock: Number(stock), minStock: Number(minStock) })}
          className="mt-2 w-full py-3 rounded-lg bg-[#1C2333] text-white text-sm font-semibold disabled:opacity-40"
        >
          {initial ? "Salvar alterações" : "Cadastrar produto"}
        </button>
        {onDelete && (
          <button onClick={onDelete} className="w-full py-3 rounded-lg text-[#C0483A] text-sm font-semibold flex items-center justify-center gap-1.5">
            <Trash2 size={15} /> Excluir produto
          </button>
        )}
      </div>
    </ModalSheet>
  );
}

// ---------------- CLIENTES ----------------
function ClientesTab({ clients, sales, onAdd, onUpdate, onDelete }) {
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState(null);
  const [query, setQuery] = useState("");

  const filtered = clients.filter((c) => c.name.toLowerCase().includes(query.toLowerCase()));
  const purchaseCount = (clientId) => sales.filter((s) => s.clientId === clientId).length;

  return (
    <div className="fade-in flex flex-col gap-4">
      <div className="flex gap-2">
        <div className="flex-1 flex items-center gap-2 bg-white rounded-lg px-3 border border-[#E5E3DD]">
          <Search size={16} className="text-[#9CA3AF]" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar cliente..."
            className="flex-1 py-2.5 text-sm bg-transparent outline-none placeholder:text-[#9CA3AF]"
          />
        </div>
        <button
          onClick={() => {
            setEditing(null);
            setShowForm(true);
          }}
          className="w-11 h-11 rounded-lg bg-[#1C2333] text-white flex items-center justify-center shrink-0"
        >
          <Plus size={20} />
        </button>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={Users}
          title={clients.length === 0 ? "Nenhum cliente cadastrado" : "Nada encontrado"}
          subtitle={clients.length === 0 ? "Cadastre nome e telefone do cliente." : "Tente outro termo de busca."}
        />
      ) : (
        <div className="flex flex-col gap-2.5">
          {filtered.map((c) => (
            <button
              key={c.id}
              onClick={() => {
                setEditing(c);
                setShowForm(true);
              }}
              className="relative bg-white rounded-lg border border-[#E5E3DD] pl-5 pr-4 py-3.5 flex items-center justify-between text-left w-full"
            >
              <span className="tag-hole" />
              <div className="min-w-0">
                <p className="font-medium text-sm truncate">{c.name}</p>
                <p className="text-xs text-[#6B7280] mt-0.5 flex items-center gap-1">
                  {c.phone && (
                    <>
                      <Phone size={11} /> {c.phone}
                    </>
                  )}
                </p>
              </div>
              <span className="font-mono-tag text-xs text-[#9CA3AF] shrink-0 ml-3">{purchaseCount(c.id)} compras</span>
            </button>
          ))}
        </div>
      )}

      {showForm && (
        <ClientFormModal
          initial={editing}
          onClose={() => setShowForm(false)}
          onSave={(vals) => {
            if (editing) onUpdate(editing.id, vals);
            else onAdd(vals);
            setShowForm(false);
          }}
          onDelete={
            editing
              ? () => {
                  onDelete(editing.id);
                  setShowForm(false);
                }
              : null
          }
        />
      )}
    </div>
  );
}

function ClientFormModal({ initial, onClose, onSave, onDelete }) {
  const [name, setName] = useState(initial?.name || "");
  const [phone, setPhone] = useState(initial?.phone || "");
  const valid = name.trim().length > 0;

  return (
    <ModalSheet onClose={onClose} title={initial ? "Editar cliente" : "Novo cliente"}>
      <div className="flex flex-col gap-3">
        <Field label="Nome do cliente">
          <input
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Nome completo"
            className="w-full px-3 py-2.5 rounded-lg border border-[#E5E3DD] text-sm outline-none focus:border-[#D98E2B]"
          />
        </Field>
        <Field label="Telefone">
          <input
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="(00) 00000-0000"
            inputMode="tel"
            className="w-full px-3 py-2.5 rounded-lg border border-[#E5E3DD] text-sm outline-none focus:border-[#D98E2B]"
          />
        </Field>
        <button
          disabled={!valid}
          onClick={() => onSave({ name: name.trim(), phone: phone.trim() })}
          className="mt-2 w-full py-3 rounded-lg bg-[#1C2333] text-white text-sm font-semibold disabled:opacity-40"
        >
          {initial ? "Salvar alterações" : "Cadastrar cliente"}
        </button>
        {onDelete && (
          <button onClick={onDelete} className="w-full py-3 rounded-lg text-[#C0483A] text-sm font-semibold flex items-center justify-center gap-1.5">
            <Trash2 size={15} /> Excluir cliente
          </button>
        )}
      </div>
    </ModalSheet>
  );
}

// ---------------- FINANCEIRO ----------------
function FinanceiroTab({ sales, expenses, onAddExpense, onDeleteExpense }) {
  const [section, setSection] = useState("resumo");
  const [closeDate, setCloseDate] = useState(todayISO());
  const [showExpenseForm, setShowExpenseForm] = useState(false);

  const today = todayISO();

  const salesToday = sales.filter((s) => s.date.slice(0, 10) === today);
  const salesMonth = sales.filter((s) => isSameMonth(s.date.slice(0, 10), today));
  const expensesToday = expenses.filter((e) => e.date === today);
  const expensesMonth = expenses.filter((e) => isSameMonth(e.date, today));

  const totalSalesMonth = salesMonth.reduce((sum, s) => sum + s.total, 0);
  const totalExpensesMonth = expensesMonth.reduce((sum, e) => sum + e.amount, 0);
  const totalSalesToday = salesToday.reduce((sum, s) => sum + s.total, 0);

  const closeSales = sales.filter((s) => s.date.slice(0, 10) === closeDate);
  const closeExpenses = expenses.filter((e) => e.date === closeDate);
  const closeSalesTotal = closeSales.reduce((sum, s) => sum + s.total, 0);
  const closeExpensesTotal = closeExpenses.reduce((sum, e) => sum + e.amount, 0);
  const byPayment = PAYMENTS.map((p) => ({
    ...p,
    total: closeSales.filter((s) => s.payment === p.id).reduce((sum, s) => sum + s.total, 0),
  })).filter((p) => p.total > 0);

  return (
    <div className="fade-in flex flex-col gap-4">
      <div className="flex gap-1.5">
        {[
          { id: "resumo", label: "Resumo" },
          { id: "despesas", label: "Despesas" },
        ].map((s) => (
          <button
            key={s.id}
            onClick={() => setSection(s.id)}
            className="chip px-3.5 py-1.5 rounded-full text-xs font-medium border"
            style={{
              background: section === s.id ? "#1C2333" : "white",
              color: section === s.id ? "#F5F4F1" : "#6B7280",
              borderColor: section === s.id ? "#1C2333" : "#E5E3DD",
            }}
          >
            {s.label}
          </button>
        ))}
      </div>

      {section === "resumo" && (
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-2.5">
            <StatCard label="Vendido hoje" value={fmtBRL(totalSalesToday)} icon={TrendingUp} accent="#3A7D5C" />
            <StatCard label="Vendido no mês" value={fmtBRL(totalSalesMonth)} icon={TrendingUp} accent="#3A7D5C" />
            <StatCard label="Despesas do mês" value={fmtBRL(totalExpensesMonth)} icon={TrendingDown} accent="#C0483A" />
            <StatCard label="Saldo do mês" value={fmtBRL(totalSalesMonth - totalExpensesMonth)} icon={Wallet} accent="#D98E2B" />
          </div>

          <div className="bg-white rounded-lg border border-[#E5E3DD] p-4">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-display text-lg font-bold flex items-center gap-1.5">
                <Receipt size={16} /> Fechamento de caixa
              </h3>
              <input
                type="date"
                value={closeDate}
                onChange={(e) => setCloseDate(e.target.value)}
                className="text-xs px-2 py-1.5 rounded-md border border-[#E5E3DD] outline-none"
              />
            </div>

            {byPayment.length > 0 ? (
              <div className="flex flex-col gap-1.5 mb-3">
                {byPayment.map((p) => (
                  <div key={p.id} className="flex items-center justify-between text-sm">
                    <span className="text-[#6B7280]">{p.label}</span>
                    <span className="font-mono-tag font-medium">{fmtBRL(p.total)}</span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-[#9CA3AF] mb-3">Nenhuma venda nesta data.</p>
            )}

            <div className="border-t border-[#E5E3DD] pt-2.5 flex flex-col gap-1.5">
              <div className="flex items-center justify-between text-sm">
                <span className="text-[#6B7280]">Entradas (vendas)</span>
                <span className="font-mono-tag font-medium text-[#3A7D5C]">{fmtBRL(closeSalesTotal)}</span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="text-[#6B7280]">Saídas (despesas)</span>
                <span className="font-mono-tag font-medium text-[#C0483A]">{fmtBRL(closeExpensesTotal)}</span>
              </div>
              <div className="flex items-center justify-between text-base pt-1">
                <span className="font-semibold">Saldo do dia</span>
                <span className="font-mono-tag font-bold text-lg">{fmtBRL(closeSalesTotal - closeExpensesTotal)}</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {section === "despesas" && (
        <div className="flex flex-col gap-3">
          <button
            onClick={() => setShowExpenseForm(true)}
            className="w-full py-3 rounded-lg bg-[#1C2333] text-white text-sm font-semibold flex items-center justify-center gap-1.5"
          >
            <Plus size={16} /> Nova despesa
          </button>

          {expenses.length === 0 ? (
            <EmptyState icon={Receipt} title="Nenhuma despesa registrada" subtitle="Registre custos, compras e contas do negócio." />
          ) : (
            <div className="flex flex-col gap-2">
              {expenses.map((e) => (
                <div key={e.id} className="bg-white rounded-lg border border-[#E5E3DD] p-3.5 flex items-center justify-between">
                  <div className="min-w-0">
                    <p className="font-medium text-sm truncate">{e.description}</p>
                    <p className="text-xs text-[#6B7280] mt-0.5">
                      {fmtDate(e.date)}{e.category ? ` · ${e.category}` : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-2.5 shrink-0 ml-2">
                    <span className="font-mono-tag text-sm font-semibold text-[#C0483A]">{fmtBRL(e.amount)}</span>
                    <button onClick={() => onDeleteExpense(e.id)} className="text-[#9CA3AF]">
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {showExpenseForm && (
        <ExpenseFormModal
          onClose={() => setShowExpenseForm(false)}
          onSave={(v) => {
            onAddExpense(v);
            setShowExpenseForm(false);
          }}
        />
      )}
    </div>
  );
}

function ExpenseFormModal({ onClose, onSave }) {
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(todayISO());
  const [category, setCategory] = useState("");

  const valid = description.trim().length > 0 && Number(amount) > 0 && date;

  return (
    <ModalSheet onClose={onClose} title="Nova despesa">
      <div className="flex flex-col gap-3">
        <Field label="Descrição">
          <input
            autoFocus
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Ex.: Compra de tecido"
            className="w-full px-3 py-2.5 rounded-lg border border-[#E5E3DD] text-sm outline-none focus:border-[#D98E2B]"
          />
        </Field>
        <Field label="Valor (R$)">
          <input
            type="number"
            inputMode="decimal"
            min="0"
            step="0.01"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="0,00"
            className="w-full px-3 py-2.5 rounded-lg border border-[#E5E3DD] text-sm outline-none focus:border-[#D98E2B] font-mono-tag"
          />
        </Field>
        <Field label="Data">
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="w-full px-3 py-2.5 rounded-lg border border-[#E5E3DD] text-sm outline-none focus:border-[#D98E2B]"
          />
        </Field>
        <Field label="Categoria (opcional)">
          <input
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            placeholder="Ex.: Matéria-prima, transporte..."
            className="w-full px-3 py-2.5 rounded-lg border border-[#E5E3DD] text-sm outline-none focus:border-[#D98E2B]"
          />
        </Field>
        <button
          disabled={!valid}
          onClick={() => onSave({ description: description.trim(), amount: Number(amount), date, category: category.trim() })}
          className="mt-1 w-full py-3 rounded-lg bg-[#1C2333] text-white text-sm font-semibold disabled:opacity-40"
        >
          Registrar despesa
        </button>
      </div>
    </ModalSheet>
  );
}

// ---------------- Shared bits ----------------
function ChipButton({ active, onClick, disabled, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="chip px-3 py-2 rounded-lg text-xs font-semibold border disabled:opacity-30"
      style={{
        background: active ? "#1C2333" : "white",
        color: active ? "#F5F4F1" : "#6B7280",
        borderColor: active ? "#1C2333" : "#E5E3DD",
      }}
    >
      {children}
    </button>
  );
}

function Field({ label, children }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-xs font-medium text-[#6B7280]">{label}</span>
      {children}
    </label>
  );
}

function EmptyState({ icon: Icon, title, subtitle }) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-14 px-6">
      <div className="w-12 h-12 rounded-full bg-[#EEEDE8] flex items-center justify-center mb-3">
        <Icon size={20} className="text-[#9CA3AF]" />
      </div>
      <p className="font-medium text-sm">{title}</p>
      <p className="text-xs text-[#9CA3AF] mt-1">{subtitle}</p>
    </div>
  );
}

function ModalSheet({ title, onClose, children }) {
  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="relative w-full max-w-md bg-[#F5F4F1] rounded-t-2xl px-5 pt-4 pb-6 fade-in max-h-[85vh] overflow-y-auto">
        <div className="w-9 h-1 bg-[#E5E3DD] rounded-full mx-auto mb-3" />
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-display text-xl font-bold">{title}</h2>
          <button onClick={onClose} className="w-8 h-8 rounded-full bg-white border border-[#E5E3DD] flex items-center justify-center">
            <X size={15} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
