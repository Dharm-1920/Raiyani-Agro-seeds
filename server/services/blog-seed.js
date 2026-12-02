// Five starter posts for farmers, added once as DRAFTS. The shop reads, edits and publishes them from Admin → Blog.
// Kept short for phone reading. No pesticide doses: readers are asked to consult the shop expert.
const { BlogPost, Counter } = require('../models');
const ONCE = 'blog-seed-2026-12';
const POSTS = [
  {
    slug: 'best-sowing-time-for-jeera-in-saurashtra', category: 'crop-guide', crops: ['jeera'], coverImage: '/assets/wix/products-2.webp',
    title: 'Best sowing time for jeera in Saurashtra',
    titleGu: 'સૌરાષ્ટ્રમાં જીરું વાવવાનો સાચો સમય',
    excerpt: 'Jeera likes cool, dry weather. Sowing at the right time gives better germination and less disease.',
    excerptGu: 'જીરુંને ઠંડું અને સૂકું વાતાવરણ ગમે છે. સાચા સમયે વાવેતર કરવાથી ઉગાવો સારો થાય છે અને રોગ ઓછો આવે છે.',
    content: `<p>Jeera (cumin) is a winter crop. It grows best in cool, dry weather and does not like heavy rain, fog or too much water.</p>
<h2>When to sow</h2>
<ul><li>In Saurashtra, the best time is usually the <strong>first half of November</strong>, once the days have cooled down.</li>
<li>Sowing too early (hot days) gives poor germination and more wilt.</li>
<li>Sowing too late brings flowering into cloudy, humid days, when blight and powdery mildew spread fast.</li></ul>
<h2>Simple tips</h2>
<ul><li>Choose a well-drained field. Jeera does not like standing water.</li>
<li>Use good, clean seed of a wilt-tolerant variety.</li>
<li>Give a light irrigation after sowing. Avoid heavy watering later.</li>
<li>Check the crop every week, especially at flowering.</li></ul>
<p>Not sure about the variety or seed for your field? Ask us at the shop or on WhatsApp.</p>`,
    contentGu: `<p>જીરું શિયાળુ પાક છે. તેને ઠંડું અને સૂકું વાતાવરણ ગમે છે. વધુ વરસાદ, ઝાકળ કે વધારે પાણી તેને માફક આવતું નથી.</p>
<h2>ક્યારે વાવવું</h2>
<ul><li>સૌરાષ્ટ્રમાં સામાન્ય રીતે <strong>નવેમ્બરના પહેલા પખવાડિયામાં</strong>, દિવસ ઠંડા થાય ત્યારે વાવેતર શ્રેષ્ઠ છે.</li>
<li>બહુ વહેલું (ગરમીમાં) વાવવાથી ઉગાવો ઓછો થાય છે અને સુકારો વધે છે.</li>
<li>બહુ મોડું વાવવાથી ફૂલ આવવાના સમયે વાદળછાયું, ભેજવાળું વાતાવરણ આવે છે અને ચરમી (કાળિયો) તથા ભૂકીછારો ઝડપથી ફેલાય છે.</li></ul>
<h2>સરળ સલાહ</h2>
<ul><li>પાણી ભરાઈ ન રહે તેવું, સારા નિતારવાળું ખેતર પસંદ કરો.</li>
<li>સુકારા સામે ટકી શકે તેવી જાતનું સારું, સાફ બિયારણ વાપરો.</li>
<li>વાવણી પછી હળવું પિયત આપો. પછી ભારે પિયત ટાળો.</li>
<li>દર અઠવાડિયે પાક તપાસો, ખાસ કરીને ફૂલ આવે ત્યારે.</li></ul>
<p>તમારા ખેતર માટે કઈ જાત કે બિયારણ લેવું તે નક્કી ન હોય તો દુકાને અથવા WhatsApp પર અમને પૂછો.</p>`,
  },
  {
    slug: 'how-to-choose-good-coriander-dhana-seed', category: 'seeds', crops: ['dhana'], coverImage: '/assets/wix/products-2.webp',
    title: 'How to choose good coriander (dhana) seed',
    titleGu: 'સારું ધાણાનું બિયારણ કેવી રીતે પસંદ કરવું',
    excerpt: 'Good seed is the first step to a good dhana crop. Check these simple things before you buy.',
    excerptGu: 'સારો ધાણાનો પાક સારા બિયારણથી શરૂ થાય છે. ખરીદતા પહેલાં આ સરળ વાતો તપાસો.',
    content: `<p>A good dhana crop starts with good seed. Before buying, check these points.</p>
<h2>On the packet</h2>
<ul><li>Company name, variety name and lot number.</li>
<li>Germination percentage and packing / test date.</li>
<li>A sealed, undamaged packet. Keep the bill.</li></ul>
<h2>Look at the seed</h2>
<ul><li>Seeds should be full, clean and of one size.</li>
<li>No broken seeds, dust, stones or insect holes.</li>
<li>No bad smell or fungus.</li></ul>
<h2>Before sowing</h2>
<ul><li>A dhana "seed" holds two seeds. Gently rub it to split it into two halves before sowing.</li>
<li>Do a home germination test: put 100 seeds on a wet cloth and count how many sprout.</li>
<li>Ask the shop about seed treatment to protect against wilt.</li></ul>`,
    contentGu: `<p>સારો ધાણાનો પાક સારા બિયારણથી શરૂ થાય છે. ખરીદતા પહેલાં આ મુદ્દા તપાસો.</p>
<h2>પેકેટ પર</h2>
<ul><li>કંપનીનું નામ, જાતનું નામ અને લોટ નંબર.</li>
<li>ઉગાવાની ટકાવારી અને પેકિંગ / ચકાસણીની તારીખ.</li>
<li>સીલ કરેલું, ફાટ્યા વગરનું પેકેટ. બિલ સાચવી રાખો.</li></ul>
<h2>બીજ જુઓ</h2>
<ul><li>દાણા ભરાવદાર, સાફ અને એકસરખા કદના હોવા જોઈએ.</li>
<li>તૂટેલા દાણા, ધૂળ, કાંકરા કે જીવાતના કાણાં ન હોવા જોઈએ.</li>
<li>ખરાબ ગંધ કે ફૂગ ન હોવી જોઈએ.</li></ul>
<h2>વાવતા પહેલાં</h2>
<ul><li>ધાણાના એક દાણામાં બે બીજ હોય છે. વાવતા પહેલાં હળવેથી ઘસીને બે ભાગ કરો.</li>
<li>ઘરે ઉગાવાની ચકાસણી કરો: ભીના કપડા પર 100 દાણા મૂકો અને કેટલા ઉગે છે તે ગણો.</li>
<li>સુકારા સામે રક્ષણ માટે બીજ માવજત વિશે દુકાને પૂછો.</li></ul>`,
  },
  {
    slug: 'wheat-seed-selection-and-seed-treatment-basics', category: 'seeds', crops: ['wheat'], coverImage: '/assets/wix/products-2.webp',
    title: 'Wheat seed selection and seed treatment basics',
    titleGu: 'ઘઉંના બિયારણની પસંદગી અને બીજ માવજતની પાયાની વાતો',
    excerpt: 'Pick the right variety, check germination and treat the seed safely before sowing.',
    excerptGu: 'યોગ્ય જાત પસંદ કરો, ઉગાવો તપાસો અને વાવતા પહેલાં બીજને સલામત રીતે માવજત આપો.',
    content: `<p>Good wheat starts with the right seed and a little care before sowing.</p>
<h2>Choosing seed</h2>
<ul><li>Pick a variety that suits your sowing time (timely or late) and your water supply.</li>
<li>Buy certified or labelled seed with a lot number and bill.</li>
<li>Seed should be bold, clean and free from broken grains and weed seeds.</li></ul>
<h2>Check germination at home</h2>
<p>Put 100 seeds on a wet cloth, roll it, and keep it moist for 4–5 days. If 85 or more sprout, the seed is good.</p>
<h2>Seed treatment basics</h2>
<ul><li>Seed treatment protects young plants from seed-borne disease and soil insects like termites.</li>
<li>If you use more than one product, the usual order is fungicide first, then insecticide, then bio-fertilizer.</li>
<li>Treat seed in the shade, wear gloves and a mask, and sow treated seed soon.</li>
<li>Never eat or feed animals with treated seed.</li></ul>
<p>Products and quantities depend on your seed and field. Ask our shop expert before treating.</p>`,
    contentGu: `<p>સારા ઘઉં માટે યોગ્ય બિયારણ અને વાવતા પહેલાં થોડી કાળજી જરૂરી છે.</p>
<h2>બિયારણની પસંદગી</h2>
<ul><li>તમારા વાવણીના સમય (સમયસર કે મોડું) અને પાણીની સગવડને અનુકૂળ જાત પસંદ કરો.</li>
<li>લોટ નંબર અને બિલ સાથે પ્રમાણિત અથવા લેબલવાળું બિયારણ ખરીદો.</li>
<li>દાણા મોટા, સાફ અને તૂટેલા દાણા તથા નીંદણના બીજ વગરના હોવા જોઈએ.</li></ul>
<h2>ઘરે ઉગાવો તપાસો</h2>
<p>ભીના કપડા પર 100 દાણા મૂકો, વાળી દો અને 4–5 દિવસ ભીનું રાખો. 85 કે વધુ ઉગે તો બિયારણ સારું છે.</p>
<h2>બીજ માવજતની પાયાની વાતો</h2>
<ul><li>બીજ માવજત નાના છોડને બીજજન્ય રોગ અને ઉધઈ જેવી જમીનની જીવાતથી બચાવે છે.</li>
<li>એકથી વધુ દવા વાપરો તો સામાન્ય ક્રમ: પહેલાં ફૂગનાશક, પછી કીટનાશક, પછી જૈવિક ખાતર.</li>
<li>છાંયડામાં માવજત આપો, હાથમોજાં અને માસ્ક પહેરો, અને માવજત આપેલું બીજ જલ્દી વાવો.</li>
<li>માવજત આપેલું બીજ ક્યારેય ખાવામાં કે પશુને ખવડાવવામાં ન વાપરો.</li></ul>
<p>કઈ દવા અને કેટલી માત્રા તે તમારા બીજ અને ખેતર પર આધાર રાખે છે. માવજત આપતા પહેલાં અમારા દુકાનના નિષ્ણાતને પૂછો.</p>`,
  },
  {
    slug: 'common-pests-in-jeera-and-dhana', category: 'pest-control', crops: ['jeera', 'dhana'], coverImage: '/assets/wix/products-1.webp',
    title: 'Common pests and diseases in jeera and dhana, and how to protect the crop',
    titleGu: 'જીરું અને ધાણામાં સામાન્ય જીવાત-રોગ અને પાકનું રક્ષણ',
    excerpt: 'Know the common problems early: aphids, thrips, blight, powdery mildew and wilt.',
    excerptGu: 'સામાન્ય તકલીફો વહેલી ઓળખો: મોલો, થ્રિપ્સ, ચરમી, ભૂકીછારો અને સુકારો.',
    content: `<p>Jeera and dhana are attacked by a few common pests and diseases. Spotting them early saves the crop.</p>
<h2>What to look for</h2>
<ul><li><strong>Aphids (molo):</strong> small green or black insects on tender shoots and flowers. Leaves curl and become sticky.</li>
<li><strong>Thrips:</strong> tiny insects that scrape leaves, leaving silver or brown marks.</li>
<li><strong>Blight (charmi / kaliyo) in jeera:</strong> brown-black spots on leaves and stems, plants dry quickly after cloudy, humid days.</li>
<li><strong>Powdery mildew (bhuki chharo):</strong> white powder on leaves and stems.</li>
<li><strong>Wilt (sukaro):</strong> plants droop and dry in patches, often in wet fields.</li></ul>
<h2>Protect the crop</h2>
<ul><li>Walk the field every week and check the underside of leaves.</li>
<li>Use yellow sticky traps to see aphids and thrips early.</li>
<li>Avoid too much water and too much nitrogen fertilizer.</li>
<li>Change the crop on the same field every year (crop rotation).</li>
<li>Remove and destroy badly affected plants.</li></ul>
<p><strong>Before spraying any medicine, consult our shop expert.</strong> The right product and dose depend on the pest, the crop stage and the weather. Always read the label and wear protection.</p>`,
    contentGu: `<p>જીરું અને ધાણામાં કેટલીક સામાન્ય જીવાત અને રોગ આવે છે. વહેલા ઓળખી લો તો પાક બચે છે.</p>
<h2>શું જોવું</h2>
<ul><li><strong>મોલો (મશી):</strong> કુમળી ડૂંખ અને ફૂલ પર નાની લીલી કે કાળી જીવાત. પાન વળી જાય અને ચીકણા થાય.</li>
<li><strong>થ્રિપ્સ:</strong> ખૂબ નાની જીવાત, પાન ઘસીને ચાંદી જેવા કે ભૂખરા ડાઘ પાડે.</li>
<li><strong>જીરુંમાં ચરમી (કાળિયો):</strong> પાન અને ડાળી પર કથ્થઈ-કાળા ડાઘ, વાદળછાયા ભેજવાળા દિવસો પછી છોડ ઝડપથી સુકાય.</li>
<li><strong>ભૂકીછારો:</strong> પાન અને ડાળી પર સફેદ પાઉડર જેવું.</li>
<li><strong>સુકારો:</strong> છોડ ઢળી પડે અને ટુકડે-ટુકડે સુકાય, મોટે ભાગે ભીના ખેતરમાં.</li></ul>
<h2>પાકનું રક્ષણ</h2>
<ul><li>દર અઠવાડિયે ખેતરમાં ફરો અને પાનની નીચેની બાજુ તપાસો.</li>
<li>મોલો અને થ્રિપ્સ વહેલા દેખાય તે માટે પીળા ચીકણા પિંજર (સ્ટીકી ટ્રેપ) લગાવો.</li>
<li>વધારે પાણી અને વધારે નાઇટ્રોજન ખાતર ટાળો.</li>
<li>એક જ ખેતરમાં દર વર્ષે પાક બદલો (પાક ફેરબદલી).</li>
<li>વધુ રોગવાળા છોડ ઉખાડીને નાશ કરો.</li></ul>
<p><strong>કોઈ પણ દવા છાંટતા પહેલાં અમારા દુકાનના નિષ્ણાતની સલાહ લો.</strong> યોગ્ય દવા અને માત્રા જીવાત, પાકની અવસ્થા અને હવામાન પર આધાર રાખે છે. હંમેશાં લેબલ વાંચો અને રક્ષણનાં સાધનો પહેરો.</p>`,
  },
  {
    slug: 'zinc-and-boron-why-micronutrients-matter', category: 'fertilizer', crops: ['wheat', 'groundnut', 'cotton', 'jeera'], coverImage: '/assets/categories/micronutrient-fertilizers.jpg',
    title: 'Micronutrients like zinc and boron: why they matter',
    titleGu: 'ઝીંક અને બોરોન જેવા સૂક્ષ્મ તત્વો: કેમ જરૂરી છે',
    excerpt: 'Plants need only a little zinc and boron, but without them yield drops. Learn the signs.',
    excerptGu: 'છોડને ઝીંક અને બોરોન થોડી માત્રામાં જ જોઈએ, પણ તેના વગર ઉત્પાદન ઘટે છે. લક્ષણો જાણો.',
    content: `<p>Plants need nitrogen, phosphorus and potash in large amounts. They also need small amounts of micronutrients like zinc and boron. A small shortage can still cut your yield.</p>
<h2>Zinc</h2>
<ul><li>Helps plants grow, make green colour and form healthy grain.</li>
<li>Signs of shortage: small new leaves, yellow stripes between veins, short plants.</li>
<li>Common in wheat, groundnut and many Saurashtra soils.</li></ul>
<h2>Boron</h2>
<ul><li>Needed for flowering, pollination and seed setting.</li>
<li>Signs of shortage: dying growing tips, flowers or squares falling, poorly filled pods and seeds.</li>
<li>Important for groundnut, cotton and oilseeds.</li></ul>
<h2>Use them wisely</h2>
<ul><li>Get a soil test (Soil Health Card) to know what your field needs.</li>
<li>Too much boron harms plants, so never guess the quantity.</li>
<li>Ask our shop expert which product and how much is right for your crop.</li></ul>`,
    contentGu: `<p>છોડને નાઇટ્રોજન, ફોસ્ફરસ અને પોટાશ વધુ માત્રામાં જોઈએ. સાથે ઝીંક અને બોરોન જેવા સૂક્ષ્મ તત્વો થોડી માત્રામાં જોઈએ. થોડી ઉણપ પણ ઉત્પાદન ઘટાડી શકે છે.</p>
<h2>ઝીંક</h2>
<ul><li>છોડના વિકાસ, લીલા રંગ અને તંદુરસ્ત દાણા માટે મદદ કરે છે.</li>
<li>ઉણપનાં લક્ષણો: નવા પાન નાના, નસો વચ્ચે પીળી પટ્ટીઓ, છોડ નીચા રહે.</li>
<li>ઘઉં, મગફળી અને સૌરાષ્ટ્રની ઘણી જમીનમાં ઉણપ સામાન્ય છે.</li></ul>
<h2>બોરોન</h2>
<ul><li>ફૂલ આવવા, પરાગનયન અને દાણા બેસવા માટે જરૂરી છે.</li>
<li>ઉણપનાં લક્ષણો: ટોચની ડૂંખ સુકાય, ફૂલ કે જીંડવા ખરી પડે, ડોડવા અને દાણા પૂરા ન ભરાય.</li>
<li>મગફળી, કપાસ અને તેલીબિયાં માટે ખાસ મહત્વનું છે.</li></ul>
<h2>સમજીને વાપરો</h2>
<ul><li>તમારા ખેતરને શું જોઈએ તે જાણવા જમીન ચકાસણી (સોઈલ હેલ્થ કાર્ડ) કરાવો.</li>
<li>વધુ બોરોન છોડને નુકસાન કરે છે, એટલે માત્રાનો અંદાજ ક્યારેય ન લગાવો.</li>
<li>તમારા પાક માટે કઈ પ્રોડક્ટ અને કેટલી માત્રા યોગ્ય છે તે અમારા દુકાનના નિષ્ણાતને પૂછો.</li></ul>`,
  },
];
async function seedOnce() {
  const claimed = await Counter.findOneAndUpdate({ _id: ONCE }, { $setOnInsert: { seq: 1 } }, { upsert: true, new: false });
  if (claimed) return 0;
  try {
    let added = 0;
    for (const post of POSTS) {
      if (await BlogPost.exists({ slug: post.slug })) continue;
      await BlogPost.create({ ...post, status: 'draft' });
      added++;
    }
    return added;
  } catch (error) { await Counter.deleteOne({ _id: ONCE }); throw error; }
}
module.exports = { seedOnce, POSTS };
