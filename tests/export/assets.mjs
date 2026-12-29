// © 2026 Araham Abeddin. Licensed under the Apache License 2.0.
// Test data: a text for every language, and an own font and icon made here
// (blocks and lines, so no other font is copied into this repo).
import { packImage } from '../../editor/js/image/store.js';
import { ZL_FORMATS } from '../../editor/js/image/formats.js';
import { image, mapPixels, turn } from '../../editor/js/image/ops.js';
import { packGlyphs, pack4, b64, FONT_SIZES, OWN_SIZES } from '../../editor/js/core/text.js';

export const TEXTS = {
	deva: 'नमस्ते, मोटर चालू है। क्षमता कृपया ₹ 250', beng: 'বাংলা ভাষা, পাম্প চালু আছে। কর্তৃপক্ষ', arab: 'موٹر چل رہی ہے۔ درجہ حرارت 24',
	nast: 'موٹر چل رہی ہے، شکریہ', guru: 'ਪੰਜਾਬੀ ਭਾਸ਼ਾ', gujr: 'ગુજરાતી ભાષા', orya: 'ଓଡ଼ିଆ ଭାଷା', taml: 'தமிழ் மொழி', telu: 'తెలుగు భాష', knda: 'ಕನ್ನಡ ಭಾಷೆ', mlym: 'മലയാളം ഭാഷ',
	hebr: 'שלום עולם 12', thai: 'ภาษาไทยเครื่องกำลังทำงานอยู่ตอนนี้และจะหยุดเวลาเก้าโมงเช้าพรุ่งนี้', ethi: 'አማርኛ ቋንቋ', lao: 'ພາສາລາວ ນ້ຳ ເຄື່ອງຈັກ', khmr: 'ភាសាខ្មែរ ព្រះរាជាណាចក្រ', mymr: 'မြန်မာဘာသာ ကျေးဇူးတင်ပါတယ်', sinh: 'ශ්‍රී ලංකාව ආරම්භ කරන්න', tibt: 'བཀྲ་ཤིས་བདེ་ལེགས། སྒྲིག་འཛུགས།', latn: 'Русский Ελληνικά Tiếng Việt Łódź',
	jpan: '日本語のテスト、ポンプ運転中。', kore: '한국어 펌프 작동 중', hans: '中文测试，水泵运行中。', mix: 'Hello नमस्ते سلام 你好 Привет',
};

const block = (w, h, seed) => Uint8Array.from({ length: w * h }, (_, i) => ((i % w) * 37 + Math.floor(i / w) * 61 + seed * 11) % 256);

/* a picture with colours, a round see-through edge and an odd width */
export const testPicture = (w = 37, h = 29) => mapPixels(image(w, h), (r, g, b, a, x, y) => { const e = Math.hypot((x + 0.5) / w - 0.5, (y + 0.5) / h - 0.5) * 2; return [(x * 255) / w, (y * 255) / h, (x * y * 3) & 255, e < 0.8 ? 255 : e > 1 ? 0 : (1 - e) * 1275]; });
const P = testPicture();
export const ownImages = () => [...ZL_FORMATS.map((f) => packImage('img_' + f, 'Test ' + f, f, [{ img: P, ms: 100 }], { dither: 'floyd', bg: '#203040' })),
	packImage('img_anim', 'Test animation', 'i4', [0, 1, 2, 3].map((q) => ({ img: turn(testPicture(32, 32), q), ms: 170 + q * 60 }))),
	packImage('img_mono', 'Test 1 bit', 'mono', [{ img: testPicture(45, 30), ms: 100 }], { dither: 'floyd', bg: '#000000' })];
/* one screen with every format */
export const imageWidgets = () => [...ZL_FORMATS, 'anim'].map((f, i) => ({ id: 'p_' + f, type: 'image', x: 4 + (i % 4) * 58, y: 4 + Math.floor(i / 4) * 50, w: i % 2 ? 37 : 50, h: 40, props: { src: 'img_' + f } }));

export function ownAssets() {
	const sizes = {};
	for (const px of FONT_SIZES) {
		const g = [];
		for (let cp = 32; cp < 127; cp++) {
			const w = cp === 32 ? 0 : 1 + ((cp * 7) % Math.ceil(px * 0.7)), h = cp === 32 ? 0 : 1 + ((cp * 5) % px);
			g.push({ cp, adv: w + 2, w, h, x: cp % 3 - 1, y: px - h, bits: pack4(block(w, h, cp), w, h) });
		}
		sizes[px] = packGlyphs(g, px, px + 4, px);
	}
	return {
		fonts: [{ id: 'blocks', name: 'Test blocks', license: 'made by this test', sizes }],
		icons: [{ id: 'my_logo', name: 'logo', license: 'made by this test', px: Object.fromEntries(OWN_SIZES.map((p) => [p, b64(pack4(block(p, p, p), p, p))])) }],
		images: ownImages(),
	};
}
