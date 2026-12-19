import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight, ArrowUpRight, BadgeCheck, Building2, Check, ChevronDown,
  CircleUserRound, Compass, ImagePlus, LayoutDashboard, ListFilter, LoaderCircle,
  LogOut, Mail, MapPin, MessageCircle, Phone, Plus, Search, ShieldCheck,
  Store, Upload, UserRound, X,
} from 'lucide-react';
import { api, auth, image } from '@appdeploy/client';

type Business = {
  id: string;
  name: string;
  category: string;
  description: string;
  city: string;
  area: string;
  address?: string;
  phone?: string;
  email?: string;
  whatsapp?: string;
  website?: string;
  logoPath?: string;
  imagePaths?: string[];
  logoUrl?: string;
  imageUrls?: string[];
  products?: ProductService[];
  status: 'pending' | 'published' | 'rejected' | 'draft';
  verified: boolean;
  createdAt?: string;
  rejectionReason?: string;
};

type ProductService = { id: string; name: string; description: string; price: string; priceUnit: string; imageUrl?: string; ctaAction: 'whatsapp' | 'call' | 'email' | 'website'; ctaUrl?: string };
type PromotionPerformance = { summary: { total: number; published: number; impressions: number; clicks: number }; campaigns: Array<{ id: string; productName: string; businessName: string; status: string; price: string; description: string; impressions: number; clicks: number; ctr: number }>; recommendations: string };
type Promotion = { id: string; businessId: string; businessName: string; productName: string; description: string; price: string; ctaLabel: string; ctaUrl: string; imageUrl?: string; status: string; expiresAt?: string };
type Account = { user: { userId: string; name: string; email: string }; role: string | null };

const categories = ['Technology', 'Hardware and Electronics', 'Phones and Accessories', 'Fashion', 'Software and Business Development', 'Banking and Finance', 'Food & Groceries', 'Home & Lifestyle', 'Education', 'Automotive', 'Health & Beauty', 'Property', 'Professional Services', 'Retail', 'Transport', 'Other'];
const cities = ['Harare', 'Bulawayo', 'Mutare', 'Gweru', 'Masvingo', 'Kwekwe', 'Chinhoyi', 'Kadoma', 'Victoria Falls', 'Other'];
const blankForm = {
  name: '', category: 'Technology', customCategory: '', description: '', city: 'Harare', area: '',
  address: '', phone: '', email: '', whatsapp: '', website: '',
};

function App() {
  const [items, setItems] = useState<Business[]>([]);
  const [mine, setMine] = useState<Business[]>([]);
  const [adminItems, setAdminItems] = useState<Business[]>([]);
  const [account, setAccount] = useState<Account | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState('');
  const [city, setCity] = useState('All Zimbabwe');
  const [category, setCategory] = useState('All categories');
  const [view, setView] = useState<'directory' | 'dashboard' | 'admin'>('directory');
  const [selected, setSelected] = useState<Business | null>(null);
  const [editing, setEditing] = useState<Business | null>(null);
  const [form, setForm] = useState(blankForm);
  const [notice, setNotice] = useState('');
  const [errorText, setErrorText] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [adminTeam, setAdminTeam] = useState<Array<{ userId: string; name: string | null; email: string | null; role: string }>>([]);
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoPreview, setLogoPreview] = useState('');
  const [listingNotes, setListingNotes] = useState('');
  const [generatingDescription, setGeneratingDescription] = useState(false);
  const [discoveryQuery, setDiscoveryQuery] = useState('');
  const [discoveryIds, setDiscoveryIds] = useState<string[] | null>(null);
  const [discoverySummary, setDiscoverySummary] = useState('');
  const [discovering, setDiscovering] = useState(false);
  const [signInGate, setSignInGate] = useState(false);
  const [legalDoc, setLegalDoc] = useState<'terms' | 'privacy' | null>(null);
  const [promotions, setPromotions] = useState<Promotion[]>([]);
  const [adminPromotions, setAdminPromotions] = useState<Promotion[]>([]);
  const [activePromotion, setActivePromotion] = useState(0);
  const [productBusiness, setProductBusiness] = useState<Business | null>(null);
  const [productName, setProductName] = useState('');
  const [productDescription, setProductDescription] = useState('');
  const [productPrice, setProductPrice] = useState('');
  const [productUnit, setProductUnit] = useState('piece');
  const [customProductUnit, setCustomProductUnit] = useState('');
  const [productCta, setProductCta] = useState<'whatsapp' | 'call' | 'email' | 'website'>('whatsapp');
  const [productCtaUrl, setProductCtaUrl] = useState('');
  const [productImage, setProductImage] = useState<File | null>(null);
  const [productNotes, setProductNotes] = useState('');
  const [productPromoCopy, setProductPromoCopy] = useState('');
  const [writingProductCopy, setWritingProductCopy] = useState(false);
  const [promotionPerformance, setPromotionPerformance] = useState<PromotionPerformance | null>(null);
  const [loadingPerformance, setLoadingPerformance] = useState(false);
  const [promoBusinessId, setPromoBusinessId] = useState('');
  const [promoName, setPromoName] = useState('');
  const [promoDescription, setPromoDescription] = useState('');
  const [promoPrice, setPromoPrice] = useState('');
  const [promoCtaLabel, setPromoCtaLabel] = useState('Contact business');
  const [promoCtaUrl, setPromoCtaUrl] = useState('');
  const [promoImage, setPromoImage] = useState<File | null>(null);

  const loadDirectory = async () => {
    try {
      const [response, promoResponse] = await Promise.all([
        api.get('/api/directory', { params: { limit: 100 } }),
        api.get('/api/promotions'),
      ]);
      setItems(response.data.items || []);
      setPromotions(promoResponse.data.items || []);
    } catch {
      setErrorText('The directory could not be loaded. Please refresh and try again.');
    } finally {
      setLoading(false);
    }
  };

  const loadPrivateData = async () => {
    try {
      const [mineResponse, adminResponse, teamResponse, promotionsResponse, performanceResponse] = await Promise.all([
        api.get('/api/my/businesses'),
        account?.role === 'admin' || account?.role === 'owner'
          ? api.get('/api/admin/businesses')
          : Promise.resolve({ data: { items: [] } }),
        account?.role === 'admin' || account?.role === 'owner'
          ? api.get('/api/admin/team')
          : Promise.resolve({ data: { members: [] } }),
        account?.role === 'admin' || account?.role === 'owner'
          ? api.get('/api/admin/promotions')
          : Promise.resolve({ data: { items: [] } }),
        account?.role === 'admin' || account?.role === 'owner'
          ? api.get('/api/admin/promotion-performance').catch(() => ({ data: null }))
          : Promise.resolve({ data: null }),
      ]);
      setMine(mineResponse.data.items || []);
      setAdminItems(adminResponse.data.items || []);
      setAdminTeam(teamResponse.data.members || []);
      setAdminPromotions(promotionsResponse.data.items || []);
      setPromotionPerformance(performanceResponse.data && typeof performanceResponse.data === 'object'
        ? {
            summary: {
              total: Number(performanceResponse.data.summary?.total) || 0,
              published: Number(performanceResponse.data.summary?.published) || 0,
              impressions: Number(performanceResponse.data.summary?.impressions) || 0,
              clicks: Number(performanceResponse.data.summary?.clicks) || 0,
            },
            campaigns: Array.isArray(performanceResponse.data.campaigns) ? performanceResponse.data.campaigns : [],
            recommendations: typeof performanceResponse.data.recommendations === 'string'
              ? performanceResponse.data.recommendations
              : 'Campaign metrics are available. More activity will help generate useful recommendations.',
          }
        : {
            summary: { total: 0, published: 0, impressions: 0, clicks: 0 },
            campaigns: [],
            recommendations: 'Campaign analytics are temporarily unavailable. Your directory and other admin tools remain available; refresh the analysis later.',
          });
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : 'Could not load your dashboard.');
    }
  };

  useEffect(() => {
    let active = true;
    loadDirectory();
    auth.getUser().then(async (user) => {
      if (!active) return;
      if (user) {
        try {
          const response = await api.get('/api/account');
          if (!active) return;
          setAccount(response.data);
          const role = response.data.role;
          if (role === 'admin' || role === 'owner') setView('admin');
        } catch {
          setErrorText('Your account could not be restored. Please sign in again.');
        }
      }
      if (active) setAuthReady(true);
    }).catch(() => {
      if (active) {
        setErrorText('Sign-in could not be restored. Please try again.');
        setAuthReady(true);
      }
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (account) loadPrivateData();
  }, [account]);

  const filtered = useMemo(() => items.filter((item) => {
    const term = query.trim().toLowerCase();
    const matchText = !term || [item.name, item.category, item.description, item.city, item.area].some((v) => (v || '').toLowerCase().includes(term));
    const matchDiscovery = !discoveryIds || discoveryIds.includes(item.id);
    return matchText && matchDiscovery && (city === 'All Zimbabwe' || item.city === city) && (category === 'All categories' || item.category === category);
  }), [items, query, city, category, discoveryIds]);

  useEffect(() => {
    if (promotions.length < 2) return;
    const timer = window.setInterval(() => setActivePromotion((current) => (current + 1) % promotions.length), 5500);
    return () => window.clearInterval(timer);
  }, [promotions.length]);

  const readImageBase64 = (file: File) => new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1] || '');
    reader.onerror = () => reject(new Error('Could not read the selected image.'));
    reader.readAsDataURL(file);
  });

  const writeProductCopy = async () => {
    if (!productBusiness || !productImage) { setErrorText('Choose a product photo before using the AI writer.'); return; }
    if (productNotes.trim().length < 5) { setErrorText('Add a few notes about the product or service first.'); return; }
    setWritingProductCopy(true); setErrorText('');
    try {
      const prepared = await image.resizeIfNeeded(productImage, { maxDimension: 1600, maxPixels: 2000000, quality: 0.82, mimeType: 'image/jpeg' });
      const response = await api.post('/api/ai/product-copy', { businessId: productBusiness.id, name: productName, notes: productNotes, price: productPrice, imageBase64: prepared.data, imageContentType: prepared.mimeType });
      setProductDescription(response.data.description || '');
      setProductPromoCopy(response.data.promotionalCopy || '');
      notify('AI product description and promotional copy generated. Review both before use.');
    } catch (err) { setErrorText(err instanceof Error ? err.message : 'AI product writing failed.'); }
    finally { setWritingProductCopy(false); }
  };

  const useProductPromoCopy = () => { setPromoDescription(productPromoCopy); notify('Promotional copy added to your promotion draft.'); };

  const addProduct = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!productBusiness || !productImage) { setErrorText('Choose a product or service image.'); return; }
    const unit = productUnit === 'custom' ? customProductUnit.trim() : productUnit;
    if (!unit) { setErrorText('Enter a price unit.'); return; }
    setBusy(true);
    try {
      await api.post('/api/businesses/' + productBusiness.id + '/products', {
        name: productName, description: productDescription, price: productPrice, priceUnit: unit,
        ctaAction: productCta, ctaUrl: productCtaUrl,
        imageBase64: await readImageBase64(productImage), imageContentType: productImage.type,
      });
      setProductName(''); setProductDescription(''); setProductPrice(''); setProductUnit('piece'); setCustomProductUnit(''); setProductCta('whatsapp'); setProductCtaUrl(''); setProductImage(null); setProductNotes(''); setProductPromoCopy('');
      await loadPrivateData(); await loadDirectory();
      notify('Product or service added to your business profile.');
    } catch (err) { setErrorText(err instanceof Error ? err.message : 'Could not add product or service.'); }
    finally { setBusy(false); }
  };

  const removeProduct = async (business: Business, product: ProductService) => {
    if (!window.confirm('Remove this product or service from your public profile?')) return;
    setBusy(true);
    try { await api.delete('/api/businesses/' + business.id + '/products/' + product.id); await loadPrivateData(); await loadDirectory(); notify('Product or service removed.'); }
    catch (err) { setErrorText(err instanceof Error ? err.message : 'Could not remove this item.'); }
    finally { setBusy(false); }
  };

  const submitPromotion = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!promoImage) { setErrorText('Attach a promotional photo.'); return; }
    setBusy(true);
    try {
      await api.post('/api/promotions', {
        businessId: promoBusinessId, productName: promoName, description: promoDescription, price: promoPrice,
        ctaLabel: promoCtaLabel, ctaUrl: promoCtaUrl,
        imageBase64: await readImageBase64(promoImage), imageContentType: promoImage.type,
      });
      setPromoName(''); setPromoDescription(''); setPromoPrice(''); setPromoCtaLabel('Contact business'); setPromoCtaUrl(''); setPromoImage(null);
      await loadPrivateData();
      notify('Promotional ad submitted for administrator approval.');
    } catch (err) { setErrorText(err instanceof Error ? err.message : 'Could not submit promotional ad.'); }
    finally { setBusy(false); }
  };

  const reviewPromotion = async (ad: Promotion, decision: 'approve' | 'reject') => {
    setBusy(true);
    try { await api.post('/api/admin/promotions/' + ad.id + '/review', { decision }); await loadPrivateData(); await loadDirectory(); notify(decision === 'approve' ? 'Promotion approved for 48 hours.' : 'Promotion rejected.'); }
    catch (err) { setErrorText(err instanceof Error ? err.message : 'Promotion review failed.'); }
    finally { setBusy(false); }
  };

  const generateListingDescription = async () => {
    if (!account) { await signIn(); return; }
    const notes = listingNotes.trim();
    if (notes.length < 12) {
      setErrorText('Add a few notes about your products, services and what makes the business useful.');
      return;
    }
    setGeneratingDescription(true);
    setErrorText('');
    try {
      const response = await api.post('/api/ai/listing-description', {
        name: form.name,
        category: form.category === 'Other' ? form.customCategory : form.category,
        city: form.city,
        area: form.area,
        notes,
      });
      setForm((current) => ({ ...current, description: response.data.description || '' }));
      notify('Your professional description is ready. Review it before submitting.');
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : 'The AI assistant could not write your description. Please try again.');
    } finally {
      setGeneratingDescription(false);
    }
  };

  const runDiscovery = async (event?: React.FormEvent) => {
    event?.preventDefault();
    const prompt = discoveryQuery.trim();
    if (prompt.length < 4) {
      setErrorText('Describe the business or service you are looking for.');
      return;
    }
    setDiscovering(true);
    setErrorText('');
    try {
      const response = await api.post('/api/ai/discover', { query: prompt });
      setDiscoveryIds(response.data.items.map((item: Business) => item.id));
      setDiscoverySummary(response.data.summary || 'Results ranked against your request.');
      setCity('All Zimbabwe');
      setCategory('All categories');
      document.getElementById('business-results')?.scrollIntoView({ behavior: 'smooth' });
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : 'AI discovery is temporarily unavailable. Try the regular filters.');
    } finally {
      setDiscovering(false);
    }
  };

  const notify = (message: string) => {
    setNotice(message);
    window.setTimeout(() => setNotice(''), 4000);
  };

  const signIn = () => {
    setErrorText('');
    setSignInGate(true);
  };

  const beginSignIn = async () => {
    setSignInGate(false);
    setErrorText('');
    try {
      await auth.signInWithRedirect();
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : 'Sign-in failed. Please try again.');
    }
  };

  const signOut = async () => {
    await auth.signOut();
    setAccount(null);
    setMine([]);
    setAdminItems([]);
    setView('directory');
    notify('You have signed out.');
  };

  const startNew = () => {
    setEditing(null);
    setForm(blankForm);
    setLogoFile(null);
    setLogoPreview('');
    setErrorText('');
    setView('dashboard');
    setSelected(null);
    setNotice('');
    document.getElementById('business-editor')?.scrollIntoView({ behavior: 'smooth' });
  };

  const startEdit = (item: Business) => {
    setEditing(item);
    setForm({
      name: item.name,
      category: categories.includes(item.category) ? item.category : 'Other',
      customCategory: categories.includes(item.category) ? '' : item.category,
      description: item.description,
      city: item.city, area: item.area, address: item.address || '',
      phone: item.phone || '', email: item.email || '', whatsapp: item.whatsapp || '',
      website: item.website || '',
    });
    setLogoFile(null);
    setLogoPreview(item.logoUrl || '');
    setView('dashboard');
    setErrorText('');
    window.setTimeout(() => document.getElementById('business-editor')?.scrollIntoView({ behavior: 'smooth' }), 80);
  };

  const saveBusiness = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setErrorText('');
    try {
      if (editing) {
        await api.put('/api/businesses/' + editing.id, form);
        notify('Your changes were saved. The listing is awaiting review if it was already published.');
      } else {
        let logoPayload: { logoBase64?: string; logoContentType?: string } = {};
        if (logoFile) {
          const base64 = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result).split(',')[1] || '');
            reader.onerror = () => reject(new Error('Could not read the business logo.'));
            reader.readAsDataURL(logoFile);
          });
          logoPayload = { logoBase64: base64, logoContentType: logoFile.type };
        }
        await api.post('/api/businesses', { ...form, ...logoPayload });
        notify('Business registered. Your listing and logo are awaiting administrator approval.');
      }
      setForm(blankForm);
      setLogoFile(null);
      setLogoPreview('');
      setEditing(null);
      await loadDirectory();
      if (account) await loadPrivateData();
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : 'Could not save the business listing.');
    } finally {
      setBusy(false);
    }
  };

  const uploadImage = async (event: React.ChangeEvent<HTMLInputElement>, kind: 'logo' | 'gallery') => {
    const file = event.target.files?.[0];
    if (!file || !editing) {
      if (!editing) setErrorText('Save the business listing first, then upload its logo or photos.');
      return;
    }
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 3 * 1024 * 1024) {
      setErrorText('Choose a PNG, JPEG or WebP image up to 3 MB.');
      return;
    }
    setBusy(true);
    setErrorText('');
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result).split(',')[1] || '');
        reader.onerror = () => reject(new Error('Could not read the image.'));
        reader.readAsDataURL(file);
      });
      await api.post('/api/businesses/' + editing.id + '/media', { base64, contentType: file.type, kind });
      await loadPrivateData();
      await loadDirectory();
      notify(kind === 'logo' ? 'Business logo uploaded.' : 'Business photo uploaded.');
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : 'Image upload failed.');
    } finally {
      setBusy(false);
      event.target.value = '';
    }
  };

  const review = async (item: Business, decision: 'publish' | 'reject') => {
    setBusy(true);
    try {
      await api.post('/api/admin/businesses/' + item.id + '/review', { decision });
      await loadPrivateData();
      await loadDirectory();
      notify(decision === 'publish' ? 'Business listing approved and published.' : 'Business listing rejected.');
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : 'Review action failed.');
    } finally {
      setBusy(false);
    }
  };

  const toggleVerified = async (item: Business) => {
    setBusy(true);
    try {
      await api.post('/api/admin/businesses/' + item.id + '/verify', {});
      await loadPrivateData();
      await loadDirectory();
      notify(item.verified ? 'Verification removed.' : 'Business verified.');
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : 'Verification update failed.');
    } finally {
      setBusy(false);
    }
  };

  const inviteAdmin = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    try {
      const response = await api.post('/api/admin/team/invite', { email: inviteEmail });
      setInviteEmail('');
      notify(response.data.emailed ? 'Administrator invitation email sent.' : 'Invitation created. Share the join link shown in the admin response.');
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : 'Could not invite administrator.');
    } finally {
      setBusy(false);
    }
  };

  const archive = async (item: Business) => {
    if (!window.confirm('Archive this listing? It will no longer appear in the public directory.')) return;
    setBusy(true);
    try {
      await api.post('/api/businesses/' + item.id + '/archive', {});
      await loadPrivateData();
      await loadDirectory();
      notify('Listing archived.');
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : 'Could not archive listing.');
    } finally {
      setBusy(false);
    }
  };

  const contactHref = (item: Business, action: string) => '/api/businesses/' + item.id + '/contact/' + action;

  return (
    <div className="platform-shell">
      <div className="topline"><span>BUILT FOR ZIMBABWEAN BUSINESS</span><span className="topline-right"><i className="pulse-dot" /> Discover. Connect. Grow.</span></div>
      <header className="nav-wrap">
        <a className="brand" href="#home"><img className="brand-logo" src="/resources/comfort-business-directory-icon.png" alt="Comfort Business Directory" /><span className="brand-copy"><strong>comfort<span>.</span></strong><small>BUSINESS DIRECTORY</small></span></a>
        <nav className="platform-nav">
          <button className={view === 'directory' ? 'nav-active' : ''} onClick={() => setView('directory')}>Explore businesses</button>
          {account && <button className={view === 'dashboard' ? 'nav-active' : ''} onClick={() => setView('dashboard')}>My dashboard</button>}
          {(account?.role === 'admin' || account?.role === 'owner') && <button className={view === 'admin' ? 'nav-active' : ''} onClick={() => setView('admin')}>Administration</button>}
          {account ? <button className="account-button" onClick={signOut}><LogOut size={15} /> Sign out</button> : <button className="nav-cta" onClick={signIn}><UserRound size={15} /> Business sign in</button>}
        </nav>
      </header>

      <main id="home">
        <section className="platform-hero">
          <div className="hero-grid" />
          <div className="hero-copy">
            <div className="eyebrow"><span className="eyebrow-line" /> ZIMBABWE'S BUSINESS DISCOVERY SPACE</div>
            <h1>Find your next<br /><em>good connection.</em></h1>
            <p className="hero-sub">Discover local businesses, independent professionals and useful services — all in one place.</p>
            <div className="hero-actions"><a href="#discover" className="button button-bright">Explore directory <ArrowUpRight size={17} /></a><button className="button button-quiet" onClick={account ? startNew : signIn}>List your business <Plus size={17} /></button></div>
            <div className="hero-footnote"><ShieldCheck size={15} /> Administrator-reviewed business listings.</div>
          </div>
          <div className="hero-art" aria-hidden="true"><div className="orbit orbit-one" /><div className="orbit orbit-two" /><div className="hero-card card-back"><span className="mini-label">LOCAL FINDS</span><div className="mini-lines"><i /><i /><i /></div></div><div className="hero-card card-front"><div className="card-top"><span className="card-symbol"><Store size={19} /></span><span className="live-tag"><i /> DIRECTORY</span></div><div className="card-heading">Your city.<br /><b>Your people.</b></div><div className="card-bottom"><span>DISCOVER MORE</span><ArrowUpRight size={18} /></div></div><div className="floating-pin"><MapPin size={17} /><span>Across Zimbabwe</span></div></div>
        </section>

        <section className="directory-section" id="discover">
          <div className="section-heading"><div><div className="eyebrow dark-eyebrow"><span className="eyebrow-line" /> THE DIRECTORY</div><h2>Find what you<br /><em>need, nearby.</em></h2></div><p>Search by business, service, city or neighbourhood. Open a profile to connect directly.</p></div>
          {promotions.length > 0 && <div className="promotion-carousel" aria-label="Approved promotional offers"><div className="promotion-track" style={{ transform: 'translateX(-' + activePromotion * 100 + '%)' }}>{promotions.map((ad) => <article className="promotion-slide" key={ad.id}><img src={ad.imageUrl} alt={ad.productName} /><div className="promotion-copy"><span className="promotion-kicker">FEATURED OFFER · {ad.businessName}</span><h3>{ad.productName}</h3><p>{ad.description}</p><strong>{ad.price}</strong></div><a className="promotion-cta" href={'/api/promotions/' + ad.id + '/click'}>{ad.ctaLabel} <ArrowUpRight size={15} /></a></article>)}</div>{promotions.length > 1 && <div className="promotion-dots">{promotions.map((ad, index) => <button key={ad.id} className={index === activePromotion ? 'active' : ''} aria-label={'Show promotion ' + (index + 1)} onClick={() => setActivePromotion(index)} />)}</div>}</div>}
          <div className="ai-discovery-panel">
            <div className="ai-discovery-heading"><span className="ai-spark">✦</span><div><strong>AI Business Discovery</strong><small>Describe what you need in your own words.</small></div></div>
            <form className="ai-discovery-form" onSubmit={runDiscovery}><input value={discoveryQuery} onChange={(e) => setDiscoveryQuery(e.target.value)} placeholder={'e.g. Find affordable phone repair shops in Bulawayo'} aria-label="Describe the business you need" /><button className="button button-dark" disabled={discovering}>{discovering ? 'Finding…' : 'Find businesses'} <ArrowRight size={16} /></button></form>
            {discoverySummary && <div className="ai-discovery-summary">{discoverySummary} <button type="button" onClick={() => { setDiscoveryIds(null); setDiscoverySummary(''); setDiscoveryQuery(''); }}>Clear AI results</button></div>}
          </div>
          <div className="search-panel">
            <div className="search-main"><Search size={19} /><input value={query} onChange={(e) => { setQuery(e.target.value); setDiscoveryIds(null); setDiscoverySummary(''); }} placeholder="Business, service, city or area..." aria-label="Search businesses" /></div>
            <label className="filter-field"><span>CATEGORY</span><select value={category} onChange={(e) => setCategory(e.target.value)}><option>All categories</option>{categories.map((c) => <option key={c}>{c}</option>)}</select><ChevronDown size={14} /></label>
            <label className="filter-field city-field"><span>LOCATION</span><select value={city} onChange={(e) => setCity(e.target.value)}><option>All Zimbabwe</option>{cities.map((c) => <option key={c}>{c}</option>)}</select><ChevronDown size={14} /></label>
            <button className="search-button" onClick={() => document.getElementById('business-results')?.scrollIntoView({ behavior: 'smooth' })}><ArrowRight size={19} /></button>
          </div>
          <div className="results-row"><div><strong className="result-count">{String(filtered.length).padStart(2, '0')}</strong><span className="result-label">{discoveryIds ? 'AI-MATCHED BUSINESSES' : 'PUBLISHED BUSINESSES'}</span></div><button className="reset-button" onClick={() => { setQuery(''); setCity('All Zimbabwe'); setCategory('All categories'); setDiscoveryIds(null); setDiscoverySummary(''); setDiscoveryQuery(''); }}><ListFilter size={14} /> Reset filters</button></div>
          <div className="listing-grid" id="business-results">
            {loading ? <div className="empty-state"><LoaderCircle className="spin" /> Loading approved businesses…</div> : filtered.map((item, index) => (
              <article className="listing-card" key={item.id}>
                <div className="listing-art">
                  {item.logoUrl ? <img src={item.logoUrl} alt={item.name + ' logo'} /> : <span className="listing-initials">{item.name.split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase()}</span>}
                  <span className="art-index">CD / {String(index + 1).padStart(2, '0')}</span>
                  {item.verified && <span className="verified-label"><BadgeCheck size={12} /> VERIFIED</span>}
                </div>
                <div className="listing-info"><div className="listing-meta"><span>{item.category}</span><span><MapPin size={12} /> {item.city}</span></div><h3>{item.name}</h3><p>{item.description}</p><button className="view-link" onClick={() => setSelected(item)}>View business <ArrowUpRight size={15} /></button></div>
              </article>
            ))}
          </div>
          {!loading && filtered.length === 0 && <div className="empty-state"><Search size={22} /><h3>No published businesses found.</h3><p>Try another location or category, or check back soon.</p></div>}
        </section>

        <section className="join-section"><div className="join-number">02 / GROW TOGETHER</div><div className="join-copy"><div className="eyebrow"><span className="eyebrow-line" /> FOR BUSINESS OWNERS</div><h2>Good work deserves<br /><em>to be discovered.</em></h2><p>Create a business account, add your brand identity and contact information, then submit your listing for administrator review.</p><button className="button button-bright" onClick={account ? startNew : signIn}>Register your business <ArrowUpRight size={17} /></button></div><div className="join-aside"><div className="join-icon"><Building2 size={25} /></div><div className="join-aside-title">Your business<br />has a place here.</div><div className="join-aside-line" /><span>LOCAL BUSINESSES · LOCAL CONNECTIONS</span></div></section>

        {view === 'dashboard' && account && <section className="workspace-section">
          <div className="workspace-heading"><div><div className="eyebrow dark-eyebrow"><span className="eyebrow-line" /> BUSINESS OWNER WORKSPACE</div><h2>My business<br /><em>dashboard.</em></h2></div><button className="button button-dark" onClick={startNew}><Plus size={16} /> Register a business</button></div>
          <div className="dashboard-grid">
            <div className="dashboard-panel"><div className="panel-heading"><LayoutDashboard size={18} /> Your listings <span>{mine.length}</span></div>{mine.length === 0 ? <div className="empty-small">You haven't registered a business yet.</div> : mine.map((item) => <div className="manage-row" key={item.id}><div><strong>{item.name}</strong><small>{item.city} · {item.category}</small></div><span className={'status-pill status-' + item.status}>{item.status}</span><button className="small-action" onClick={() => startEdit(item)}>Edit</button><button className="small-action danger-action" onClick={() => archive(item)}>Archive</button></div>)}</div>
            <div className="dashboard-panel account-panel"><div className="panel-heading"><CircleUserRound size={18} /> Account</div><strong>{account.user.name || 'Business owner'}</strong><small>{account.user.email}</small><p>Your private contact information is stored with your listing and is not returned in public directory profiles.</p></div>
          </div>
          <div className="dashboard-panel product-manager-panel"><div className="panel-heading"><Store size={18} /> Products and services <span>Maximum 5 per approved business</span></div>{mine.filter((business) => business.status === 'published').length === 0 ? <div className="empty-small">Your product and service catalogue unlocks after your business listing is approved.</div> : mine.filter((business) => business.status === 'published').map((business) => <div className="product-manager-business" key={business.id}><div className="manage-row"><div><strong>{business.name}</strong><small>{(business.products || []).length} of 5 items published</small></div><button className="small-action" onClick={() => setProductBusiness(productBusiness?.id === business.id ? null : business)}>{productBusiness?.id === business.id ? 'Close' : 'Manage catalogue'}</button></div>{productBusiness?.id === business.id && <><div className="owner-product-list">{(business.products || []).map((product) => <div className="owner-product-row" key={product.id}>{product.imageUrl && <img src={product.imageUrl} alt={product.name} />}<div><strong>{product.name}</strong><small>{product.price} / {product.priceUnit}</small></div><button className="small-action danger-action" disabled={busy} onClick={() => removeProduct(business, product)}>Remove</button></div>)}</div>{(business.products || []).length < 5 && <form className="business-form product-form" onSubmit={addProduct}><label>PRODUCT / SERVICE NAME<input required maxLength={100} value={productName} onChange={(e) => setProductName(e.target.value)} placeholder="e.g. Laptop screen replacement" /></label><label>OWNER NOTES FOR AI<textarea required maxLength={700} rows={2} value={productNotes} onChange={(e) => setProductNotes(e.target.value)} placeholder="What is it? Key features, uses, who it is for…" /></label><button type="button" className="small-action ai-copy-button" disabled={writingProductCopy || busy || !productImage || !productName.trim() || productNotes.trim().length < 5} onClick={writeProductCopy}>{writingProductCopy ? 'Writing from photo…' : '✦ Generate description + promo copy'}</button><label>PRODUCT / SERVICE DESCRIPTION<textarea required maxLength={500} rows={3} value={productDescription} onChange={(e) => setProductDescription(e.target.value)} placeholder="AI-generated copy appears here; review and edit it." /></label>{productPromoCopy && <div className="ai-promo-copy"><strong>Suggested promotional copy</strong><p>{productPromoCopy}</p><button type="button" className="small-action" onClick={useProductPromoCopy}>Use in promotion draft</button></div>}<div className="form-two"><label>PRICE / PRICE RANGE<input required maxLength={100} value={productPrice} onChange={(e) => setProductPrice(e.target.value)} placeholder="e.g. $15–$25 or From $10" /></label><label>PRICE PER / UNIT<select value={productUnit} onChange={(e) => setProductUnit(e.target.value)}><option>piece</option><option>project</option><option>day</option><option>week</option><option>month</option><option>kg</option><option>litre</option><option>hour</option><option>service</option><option value="custom">Custom unit…</option></select></label></div>{productUnit === 'custom' && <label>CUSTOM PRICE UNIT<input required value={customProductUnit} onChange={(e) => setCustomProductUnit(e.target.value)} placeholder="e.g. per consultation" /></label>}<label>PRODUCT / SERVICE IMAGE<input required type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => setProductImage(e.target.files?.[0] || null)} /></label><div className="form-two"><label>CONTACT BUTTON<select value={productCta} onChange={(e) => setProductCta(e.target.value as typeof productCta)}><option value="whatsapp">WhatsApp business</option><option value="call">Call business</option><option value="email">Email business</option><option value="website">Custom website / order link</option></select></label>{productCta === 'website' && <label>CONTACT LINK<input required type="url" value={productCtaUrl} onChange={(e) => setProductCtaUrl(e.target.value)} placeholder="https://..." /></label>}</div><button className="button button-dark" disabled={busy}>{busy ? 'Saving…' : 'Add product / service'} <Plus size={15} /></button></form>}</>}</div>)}</div>
          <div className="dashboard-panel promotion-owner-panel"><div className="panel-heading"><ImagePlus size={18} /> Promote a product or service</div><p className="team-note">Submit one promotional ad every seven days. Each approved ad appears in the directory carousel for 48 hours, then expires automatically.</p>{mine.filter((business) => business.status === 'published').length === 0 ? <div className="empty-small">An approved business listing is required before submitting a promotion.</div> : <form className="business-form product-form" onSubmit={submitPromotion}><label>BUSINESS<select required value={promoBusinessId} onChange={(e) => setPromoBusinessId(e.target.value)}><option value="">Choose your approved business</option>{mine.filter((business) => business.status === 'published').map((business) => <option key={business.id} value={business.id}>{business.name}</option>)}</select></label><label>PRODUCT / SERVICE NAME<input required maxLength={100} value={promoName} onChange={(e) => setPromoName(e.target.value)} /></label><label>SHORT DESCRIPTION<textarea required maxLength={320} rows={2} value={promoDescription} onChange={(e) => setPromoDescription(e.target.value)} /></label><label>PRICE / PRICE RANGE<input required value={promoPrice} onChange={(e) => setPromoPrice(e.target.value)} placeholder="e.g. From $20" /></label><label>PROMOTIONAL PHOTO<input required type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => setPromoImage(e.target.files?.[0] || null)} /></label><div className="form-two"><label>CTA BUTTON LABEL<input required maxLength={32} value={promoCtaLabel} onChange={(e) => setPromoCtaLabel(e.target.value)} /></label><label>CTA LINK<input required type="url" value={promoCtaUrl} onChange={(e) => setPromoCtaUrl(e.target.value)} placeholder="https://wa.me/... or website" /></label></div><button className="button button-dark" disabled={busy}>Submit promotion for review <ArrowUpRight size={15} /></button></form>}</div>
          <div className="editor-panel" id="business-editor"><div className="panel-heading"><Store size={18} /> {editing ? 'Edit business details' : 'Register a business'}</div><form onSubmit={saveBusiness} className="business-form">
            <label>BUSINESS NAME<input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Your registered business name" /></label>
            <div className="form-two"><label>CATEGORY<select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value, customCategory: e.target.value === 'Other' ? form.customCategory : '' })}>{categories.map((c) => <option key={c}>{c}</option>)}</select></label><label>CITY / TOWN<select value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })}>{cities.map((c) => <option key={c}>{c}</option>)}</select></label></div>
            {form.category === 'Other' && <label>SPECIFY BUSINESS CATEGORY<input required maxLength={80} value={form.customCategory} onChange={(e) => setForm({ ...form, customCategory: e.target.value })} placeholder="Enter your business category" /></label>}
            <label>AREA / SUBURB<input required value={form.area} onChange={(e) => setForm({ ...form, area: e.target.value })} placeholder="e.g. Avondale, CBD, Hillside" /></label>
            <div className="ai-listing-assistant"><div className="ai-assistant-heading"><span className="ai-spark">✦</span><div><strong>AI Listing Assistant</strong><small>Turn a few notes into a clear, professional business description.</small></div></div><textarea rows={2} maxLength={900} value={listingNotes} onChange={(e) => setListingNotes(e.target.value)} placeholder="Add quick notes: products, services, experience, specialities, who you serve…" /><button type="button" className="button button-quiet-light" disabled={generatingDescription} onClick={generateListingDescription}>{generatingDescription ? 'Writing description…' : 'Generate description'} <ArrowRight size={15} /></button></div>
            <label>BUSINESS DESCRIPTION<textarea required rows={4} maxLength={1200} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Your AI-written description will appear here. Review and edit it before submitting." /></label>
            <div className="private-fields-heading"><ShieldCheck size={16} /> PRIVATE BUSINESS CONTACT DETAILS <span>Not displayed as text on public profiles</span></div>
            <div className="form-two"><label>PHONE<input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="+263..." /></label><label>WHATSAPP<input value={form.whatsapp} onChange={(e) => setForm({ ...form, whatsapp: e.target.value })} placeholder="+263..." /></label></div>
            <div className="form-two"><label>EMAIL<input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="business@example.com" /></label><label>WEBSITE <span className="optional">(optional)</span><input value={form.website} onChange={(e) => setForm({ ...form, website: e.target.value })} placeholder="https://..." /></label></div>
            <label>FULL PHYSICAL ADDRESS <span className="optional">(used by Locate Business button)</span><textarea rows={2} value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} placeholder="Street, building, suburb, city" /></label>
            <div className="media-upload-grid">
              <label className="upload-tile"><ImagePlus size={20} /> {editing ? 'Replace business logo' : 'Upload business logo'}<input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 3 * 1024 * 1024) {
                  setErrorText('Choose a PNG, JPEG or WebP logo up to 3 MB.');
                  e.target.value = '';
                  return;
                }
                if (editing) uploadImage(e, 'logo');
                else {
                  setLogoFile(file);
                  setLogoPreview(URL.createObjectURL(file));
                }
              }} /></label>
              {editing && <label className="upload-tile"><Upload size={20} /> Add business photo<input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => uploadImage(e, 'gallery')} /></label>}
              <span>PNG, JPEG or WebP · Maximum 3 MB per image. Your logo can be attached during the first registration.</span>
            </div>
            {(logoPreview || (editing && (editing.imageUrls || []).length > 0)) && <div className="media-preview">{logoPreview && <img src={logoPreview} alt="Business logo preview" />}{editing && (editing.imageUrls || []).map((url) => <img key={url} src={url} alt="Business gallery" />)}</div>}
            <div className="form-actions"><button type="button" className="button button-quiet-light" onClick={() => { setEditing(null); setForm(blankForm); }}>Clear form</button><button className="button button-dark" disabled={busy} type="submit">{busy ? 'Saving…' : editing ? 'Save changes' : 'Submit for approval'} <ArrowUpRight size={16} /></button></div>
          </form></div>
        </section>}

        {view === 'admin' && account && (account.role === 'admin' || account.role === 'owner') && <section className="workspace-section">
          <div className="workspace-heading"><div><div className="eyebrow dark-eyebrow"><span className="eyebrow-line" /> ADMINISTRATION</div><h2>Review. Verify.<br /><em>Manage.</em></h2></div><span className="admin-role"><ShieldCheck size={15} /> {account.role}</span></div>
          <div className="admin-summary"><div><strong>{adminItems.filter((i) => i.status === 'pending').length}</strong><span>Awaiting review</span></div><div><strong>{adminItems.filter((i) => i.status === 'published').length}</strong><span>Published</span></div><div><strong>{adminItems.filter((i) => i.verified).length}</strong><span>Verified</span></div></div>
          <div className="dashboard-panel"><div className="panel-heading"><ListFilter size={18} /> Business applications</div>{adminItems.length === 0 ? <div className="empty-small">No business applications to review.</div> : adminItems.map((item) => <div className="admin-row" key={item.id}><div className="admin-business"><strong>{item.name}</strong><small>{item.category} · {item.city} · {item.area}</small><p>{item.description}</p></div><span className={'status-pill status-' + item.status}>{item.status}</span><div className="admin-actions">{item.status === 'pending' && <><button className="small-action approve-action" disabled={busy} onClick={() => review(item, 'publish')}>Approve</button><button className="small-action danger-action" disabled={busy} onClick={() => review(item, 'reject')}>Reject</button></>}{item.status === 'published' && <button className="small-action" disabled={busy} onClick={() => toggleVerified(item)}>{item.verified ? 'Remove verification' : 'Verify business'}</button>}</div></div>)}</div>
          <div className="dashboard-panel admin-promotion-panel"><div className="panel-heading"><ImagePlus size={18} /> Promotional ad approvals <span>{adminPromotions.filter((ad) => ad.status === 'pending').length} pending</span></div>{adminPromotions.length === 0 ? <div className="empty-small">No promotional ads submitted yet.</div> : adminPromotions.map((ad) => <div className="admin-row" key={ad.id}>{ad.imageUrl && <img className="admin-promo-thumb" src={ad.imageUrl} alt={ad.productName} />}<div className="admin-business"><strong>{ad.productName}</strong><small>{ad.businessName} · {ad.price}</small><p>{ad.description}</p></div><span className={'status-pill status-' + ad.status}>{ad.status}</span>{ad.status === 'pending' && <div className="admin-actions"><button className="small-action approve-action" disabled={busy} onClick={() => reviewPromotion(ad, 'approve')}>Approve · 48h</button><button className="small-action danger-action" disabled={busy} onClick={() => reviewPromotion(ad, 'reject')}>Reject</button></div>}</div>)}</div>
          <div className="dashboard-panel admin-create-promotion"><div className="panel-heading"><Plus size={18} /> Create a promotional ad</div><p className="team-note">Administrators can create an ad for any approved business. It enters the same approval and 48-hour publication workflow.</p><form className="business-form product-form" onSubmit={submitPromotion}><label>APPROVED BUSINESS<select required value={promoBusinessId} onChange={(e) => setPromoBusinessId(e.target.value)}><option value="">Choose business</option>{adminItems.filter((business) => business.status === 'published').map((business) => <option key={business.id} value={business.id}>{business.name}</option>)}</select></label><label>PRODUCT / SERVICE NAME<input required maxLength={100} value={promoName} onChange={(e) => setPromoName(e.target.value)} /></label><label>SHORT DESCRIPTION<textarea required maxLength={320} rows={2} value={promoDescription} onChange={(e) => setPromoDescription(e.target.value)} /></label><label>PRICE / PRICE RANGE<input required value={promoPrice} onChange={(e) => setPromoPrice(e.target.value)} /></label><label>PROMOTIONAL PHOTO<input required type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => setPromoImage(e.target.files?.[0] || null)} /></label><div className="form-two"><label>CTA BUTTON LABEL<input required maxLength={32} value={promoCtaLabel} onChange={(e) => setPromoCtaLabel(e.target.value)} /></label><label>CTA LINK<input required type="url" value={promoCtaUrl} onChange={(e) => setPromoCtaUrl(e.target.value)} placeholder="https://..." /></label></div><button className="button button-dark" disabled={busy}>Submit admin promotion <ArrowUpRight size={15} /></button></form></div>
          <div className="dashboard-panel promotion-analytics-panel"><div className="panel-heading"><Compass size={18} /> AI Promotion Performance Assistant</div>{loadingPerformance ? <div className="empty-small">Analysing campaign activity…</div> : promotionPerformance ? <><div className="promotion-metric-grid"><div><strong>{promotionPerformance.summary.impressions}</strong><span>Recorded impressions</span></div><div><strong>{promotionPerformance.summary.clicks}</strong><span>CTA clicks</span></div><div><strong>{promotionPerformance.summary.impressions ? (promotionPerformance.summary.clicks / promotionPerformance.summary.impressions * 100).toFixed(1) + '%' : '—'}</strong><span>Overall click rate</span></div><div><strong>{promotionPerformance.summary.published}</strong><span>Active campaigns</span></div></div><div className="promotion-performance-list">{promotionPerformance.campaigns.length === 0 ? <p>No campaign data yet. Submit and approve a promotion to begin tracking.</p> : promotionPerformance.campaigns.map((campaign) => <div className="promotion-performance-row" key={campaign.id}><div><strong>{campaign.productName}</strong><small>{campaign.businessName} · {campaign.status} · {campaign.price}</small></div><span>{campaign.impressions} views</span><span>{campaign.clicks} clicks</span><b>{campaign.ctr}% CTR</b></div>)}</div><div className="ai-recommendations"><strong>✦ AI recommendations</strong><p>{promotionPerformance.recommendations}</p></div><button className="small-action" disabled={busy} onClick={loadPrivateData}>Refresh campaign analysis</button></> : <div className="empty-small">Campaign analysis is not available yet.</div>}</div>
          <div className="dashboard-panel admin-team-panel"><div className="panel-heading"><ShieldCheck size={18} /> Administrator access <span>{adminTeam.length}</span></div><p className="team-note">Only people explicitly invited and accepted into the administrator role can see this portal. All other signed-in users remain business owners.</p>{adminTeam.map((member) => <div className="manage-row" key={member.userId}><div><strong>{member.name || member.email || 'Administrator'}</strong><small>{member.email || 'Verified account'}</small></div><span className="status-pill status-published">{member.role}</span></div>)}</div>
          {account.role === 'owner' && <form className="invite-panel" onSubmit={inviteAdmin}><div><strong>Promote a business owner to administrator</strong><small>Send an administrator invitation to the person's verified sign-in email. They receive access after accepting.</small></div><input type="email" required value={inviteEmail} onChange={(e) => setInviteEmail(e.target.value)} placeholder="business-owner@example.com" /><button className="button button-dark" disabled={busy}>Invite as admin <ArrowRight size={15} /></button></form>}
        </section>}
      </main>

      <footer className="site-footer"><div className="footer-main"><a className="brand footer-brand" href="#home"><img className="brand-logo" src="/resources/comfort-business-directory-icon.png" alt="Comfort Business Directory" /><span className="brand-copy"><strong>comfort<span>.</span></strong><small>BUSINESS DIRECTORY</small></span></a><span className="footer-note">A little more connected, one business at a time.</span><nav className="footer-legal" aria-label="Legal information"><button type="button" onClick={() => setLegalDoc('terms')}>Terms of Service</button><button type="button" onClick={() => setLegalDoc('privacy')}>Privacy Policy</button></nav></div><div className="footer-bottom"><span className="footer-copy">© 2026 Comfort Business Directory. All rights Reserved.</span><span className="footer-developer">Made with <span aria-label="love">❤️</span> by <strong>Comfort Designs</strong> · <a href="tel:+263772824132">+263772824132</a></span></div></footer>

      {errorText && <div className="toast toast-error"><X size={16} /> {errorText}<button onClick={() => setErrorText('')} aria-label="Dismiss"><X size={14} /></button></div>}
      {notice && <div className="toast"><Check size={16} /> {notice}</div>}

      {signInGate && <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) setSignInGate(false); }}><section className="modal-card legal-gate" role="dialog" aria-modal="true" aria-labelledby="legal-gate-title"><button className="modal-close" onClick={() => setSignInGate(false)} aria-label="Close"><X /></button><div className="eyebrow dark-eyebrow"><span className="eyebrow-line" /> BEFORE YOU CONTINUE</div><h2 id="legal-gate-title">A few important details.</h2><p>By continuing to sign in, you acknowledge that you have had the opportunity to read our Terms of Service and Privacy Policy.</p><div className="legal-gate-links"><button type="button" onClick={() => setLegalDoc('terms')}>Read Terms of Service <ArrowUpRight size={15} /></button><button type="button" onClick={() => setLegalDoc('privacy')}>Read Privacy Policy <ArrowUpRight size={15} /></button></div><button className="button button-dark legal-continue" onClick={beginSignIn}>Continue to sign in <ArrowRight size={16} /></button></section></div>}

      {legalDoc && <div className="modal-backdrop legal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) setLegalDoc(null); }}><section className="modal-card legal-document" role="dialog" aria-modal="true" aria-labelledby="legal-title"><button className="modal-close" onClick={() => setLegalDoc(null)} aria-label="Close"><X /></button><div className="eyebrow dark-eyebrow"><span className="eyebrow-line" /> COMFORT BUSINESS DIRECTORY</div><h2 id="legal-title">{legalDoc === 'terms' ? 'Terms of Service' : 'Privacy Policy'}</h2><p className="legal-effective">Effective date: 19 December 2026</p>{legalDoc === 'terms' ? <div className="legal-copy"><h3>1. About this service</h3><p>Comfort Business Directory is a directory platform intended to help people discover businesses and services, and help business owners publish business profiles. The platform is operated by Comfort Designs in Zimbabwe.</p><h3>2. Accounts and business listings</h3><p>You must provide accurate, current information when creating an account or submitting a listing. You are responsible for your account activity and for having permission to publish the business name, logo, images, descriptions and contact details you submit. Keep your sign-in credentials secure and notify us if you suspect unauthorised access.</p><h3>3. Review and publication</h3><p>Listings may be reviewed, edited for compliance, approved, rejected, suspended or removed. Submission does not guarantee publication, verification, ranking or continued availability. Verification is a directory status and is not a guarantee of quality, licensing, solvency or performance.</p><h3>4. AI-assisted content and discovery</h3><p>AI-generated descriptions and discovery results are aids, not guarantees. Business owners must check generated text for accuracy before publishing. Visitors should independently confirm services, prices, availability, credentials and other important details directly with the business.</p><h3>5. Contact and transactions</h3><p>Contact actions may open your device's phone, email, messaging or map application, or a third-party service such as WhatsApp or Google Maps. Comfort Business Directory does not broker, supervise or guarantee transactions between visitors and listed businesses. You are responsible for your own enquiries, decisions, payments and safety precautions.</p><h3>6. Acceptable use and intellectual property</h3><p>Do not submit unlawful, misleading, abusive, infringing or malicious content; impersonate another person or business; scrape or misuse directory data; or interfere with the service. You retain ownership of content you submit and grant us permission to host, display, format and use it to operate and promote the directory. Do not use another party's material without permission.</p><h3>7. Availability and liability</h3><p>We work to keep the directory useful and available but provide it on an as-available basis. To the extent permitted by applicable law, we do not warrant uninterrupted service or accept responsibility for third-party businesses, user content, external services or transactions between users. Nothing in these terms excludes liability that cannot lawfully be excluded.</p><h3>8. Suspension, changes and contact</h3><p>We may update these terms or suspend access where reasonably necessary to protect users or the service. Material changes will be reflected on this page. Questions or concerns: comfort.designszw@gmail.com or +263772824132.</p></div> : <div className="legal-copy"><h3>1. Who we are</h3><p>Comfort Business Directory is operated by Comfort Designs in Zimbabwe. This policy explains how we handle information when you browse the directory or use a business-owner account.</p><h3>2. Information we collect</h3><p>We may process account details supplied by the sign-in provider, such as your name, email address and account identifier; business listing details, logos and images; business contact information supplied by owners; and information needed to operate, secure and troubleshoot the service.</p><h3>3. How information is used</h3><p>We use information to authenticate accounts, create and manage listings, review submissions, provide directory search and AI-assisted features, enable visitor-initiated contact actions, respond to support requests, prevent misuse and maintain the service.</p><h3>4. Public listings and contact actions</h3><p>Published business names, categories, descriptions, locations, logos and approved images may be visible to visitors. Business phone, WhatsApp and email details are used to complete the contact action chosen by a visitor and are not displayed as plain contact text in public listing data. When a visitor selects a contact button, the browser may be redirected to the relevant phone, email or third-party messaging application.</p><h3>5. AI features and service providers</h3><p>Notes submitted to the AI Listing Assistant and search prompts submitted to AI Business Discovery are processed to provide those features. Do not include passwords, payment credentials or sensitive personal information in prompts. We rely on hosting, authentication, storage, AI and other technical providers to operate the directory. Third-party services have their own privacy terms and practices.</p><h3>6. Security and retention</h3><p>We use reasonable technical and organisational measures to protect information, but no online service can guarantee absolute security. We retain information for as long as needed to operate accounts and listings, meet legitimate operational needs, resolve disputes and comply with applicable obligations. Backups or records may persist for a limited period after a change or deletion.</p><h3>7. Your choices and rights</h3><p>You can review and update business information through your account and may contact us to request access, correction or deletion of personal information, subject to applicable law and legitimate record-keeping needs. You may also choose not to use optional contact or AI features.</p><h3>8. Children and policy updates</h3><p>The directory is intended for general business discovery and business owners, not for collecting information from children. We may update this policy as the service changes; the effective date above will be revised when updates are made. Contact: comfort.designszw@gmail.com or +263772824132.</p></div>}<div className="legal-document-actions"><button className="button button-dark" onClick={() => setLegalDoc(null)}>Close</button></div></section></div>}

      {selected && <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) setSelected(null); }}><section className="modal-card detail-modal" role="dialog" aria-modal="true" aria-labelledby="detail-title"><button className="modal-close" onClick={() => setSelected(null)} aria-label="Close"><X /></button><div className="detail-banner">{selected.logoUrl ? <img src={selected.logoUrl} alt={selected.name + ' logo'} /> : <span className="listing-initials">{selected.name.split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase()}</span>}</div><div className="modal-content"><div className="listing-meta"><span>{selected.category}</span><span><MapPin size={12} /> {selected.city} · {selected.area}</span></div><h2 id="detail-title">{selected.name} {selected.verified && <BadgeCheck className="inline-verified" size={19} />}</h2><p>{selected.description}</p>{(selected.imageUrls || []).length > 0 && <div className="profile-gallery">{selected.imageUrls?.map((url) => <img key={url} src={url} alt={selected.name + ' gallery'} />)}</div>}{(selected.products || []).length > 0 && <section className="public-products"><div className="public-products-heading"><span>PRODUCTS & SERVICES</span><small>{selected.products?.length} featured items</small></div><div className="public-products-grid">{selected.products?.map((product) => <article className="public-product-card" key={product.id}>{product.imageUrl && <img src={product.imageUrl} alt={product.name} />}<div><h3>{product.name}</h3><p>{product.description}</p><strong>{product.price} / {product.priceUnit}</strong><a href={product.ctaAction === 'website' ? product.ctaUrl : contactHref(selected, product.ctaAction)} target={product.ctaAction === 'website' ? '_blank' : undefined} rel={product.ctaAction === 'website' ? 'noreferrer' : undefined}>{product.ctaAction === 'whatsapp' ? 'Contact on WhatsApp' : product.ctaAction === 'call' ? 'Call business owner' : product.ctaAction === 'email' ? 'Email business owner' : 'View / order'} <ArrowUpRight size={14} /></a></div></article>)}</div></section>}<div className="contact-actions"><a href={contactHref(selected, 'call')}><Phone size={16} /> Call Business</a><a href={contactHref(selected, 'email')}><Mail size={16} /> Email Business</a><a href={contactHref(selected, 'whatsapp')}><MessageCircle size={16} /> WhatsApp Business</a><a href={contactHref(selected, 'locate')}><MapPin size={16} /> Locate Business</a></div><div className="privacy-note"><ShieldCheck size={15} /> Contact details are protected and opened only when you choose an action.</div></div></section></div>}
    </div>
  );
}

export default App;
