# asset-prompts.md — Prompt สร้างกราฟิกสำหรับสไลด์ Track NCD (ChatGPT)

> ใช้คู่กับสไลด์ [[20261215-03-pitch-slides.html]] (6 แผ่น) — สไตล์ที่เลือก: **flat vector**
> ที่มาของข้อมูล: `README.md`, `CLAUDE.md`, `frontend/src/styles/design-system.css`, [[20261215-01-pitch-brief]]
> ไม่พบไฟล์ `spec.md` ในโปรเจกต์ spec จริงอยู่ที่ `docs/01-requirements/01-spec/`

## 0) ข้อมูลจากไฟล์ที่ใช้ใน prompt

| รายการ | ค่า | ที่มา |
|---|---|---|
| ชื่อแอป | Track NCD | README.md |
| ผู้ใช้ | พยาบาลและแพทย์คลินิกโรคไม่ติดต่อเรื้อรัง (NCD) | spec 20260822 |
| งานหลัก | ดูความเสี่ยงและสถานะควบคุมโรคของผู้ป่วยก่อนซักประวัติ (ค้นหา HN → ผลประเมิน → สีควบคุมโรค) | Pitch Brief |
| สีหลัก (primary) | `#0F766E` (teal) | `--primary` |
| สีรอง (secondary) | `#1B1E3C` (navy เข้ม แถบเมนูของแอป) | `--nav-bg` |
| สีเน้น (accent) | `#F59E0B` (amber) | `--fill-caution` |

**หมายเหตุสีรอง:** CSS ไม่มีสีรองที่เป็นสีแยกชัดเจน (`--secondary-tint-*` เป็น teal อ่อนของสีหลักเอง) ผมจึงเลือก navy `#1B1E3C` ที่แอปใช้เป็นแถบเมนูและตรงกับแผ่นสไลด์ที่เป็นพื้นเข้ม ถ้าอยากได้สีอื่น แก้ hex ในข้อ 1 ที่เดียว แล้วใช้ prompt เดิมได้ทั้งหมด

## 1) Style card prompt (สร้างก่อน แล้วแนบภาพนี้ในทุก prompt ถัดไป)

วางข้อความนี้ใน ChatGPT เพื่อสร้าง "ภาพอ้างอิงสไตล์" 1 ภาพ ตรวจว่าสไตล์ถูกใจก่อน แล้วค่อยทำชิ้นอื่น

```text
Create a visual style reference card (style sheet) for an illustration set
for "Track NCD", a clinical decision-support web app used by nurses and
doctors in a hospital chronic-disease (NCD) clinic. The set will be used in
a pitch deck about checking a patient's risk and disease-control status
before taking the patient's history.

Style: flat vector illustration. Clean geometric shapes, solid fills, no
gradients, no outlines heavier than 4 px, soft rounded corners, no shadows,
no textures, generous empty space. Friendly, calm, trustworthy, medical but
not cold.

Brand palette (use ONLY these colors plus white and transparent):
- Primary teal #0F766E (main shapes)
- Secondary navy #1B1E3C (small contrast parts, outlines)
- Accent amber #F59E0B (one small highlight per object)
You may use lighter tints of the primary teal (for example #99F6E4 and
#F0FDFA) for secondary shapes. No other hues.

Show on the card: the three palette swatches as plain color chips with no
labels, and 4 small sample objects in this style (a stethoscope, a clipboard,
a magnifying glass, a gear), each on a transparent or plain white background.

Strict rules: no text, no letters, no numbers, no logos, no watermarks,
no screenshots or drawings of an app screen or user interface, no real
human faces (if a person is ever needed, use a faceless simplified figure).
```

## 2) Shot list (9 ชิ้น)

ทุกชิ้น: PNG พื้นโปร่งใส, วัตถุอยู่กลางภาพ, เว้นขอบรอบวัตถุอย่างน้อย 10%

| # | ชื่อไฟล์ | ใช้แผ่น | แนวคิดภาพ | อัตราส่วน | ขนาดแนะนำ |
|---|---|---|---|---|---|
| 1 | `01-hero.png` | แผ่น 1 (ชื่อโปรเจกต์) | หูฟังแพทย์ที่สายโค้งเป็นเส้นทาง (track) ต่อกับรูปหัวใจเรียบ | 1:1 | 1024×1024 |
| 2 | `02-problem.png` | แผ่น 2 (ปัญหา) | นาฬิกาทรายข้างกองกระดาษผล lab (กระดาษว่าง) | 1:1 | 1024×1024 |
| 3 | `03-dt-1.png` | แผ่น 3 ขั้น 1 ฟัง | ฟองคำพูดว่าง 2 ฟองซ้อนกัน มีหูอยู่ด้านหนึ่ง | 1:1 | 1024×1024 |
| 4 | `03-dt-2.png` | แผ่น 3 ขั้น 2 ต้นแบบ | ดินสอ ไม้บรรทัด และตัวต่อจิ๊กซอว์ | 1:1 | 1024×1024 |
| 5 | `03-dt-3.png` | แผ่น 3 ขั้น 3 ทดสอบ | แว่นขยายเหนือเช็กลิสต์ที่มีเครื่องหมายถูก | 1:1 | 1024×1024 |
| 6 | `03-dt-4.png` | แผ่น 3 ขั้น 4 ปรับ | เฟืองกับประแจและลูกศรวนรอบ | 1:1 | 1024×1024 |
| 7 | `05-ai.png` | แผ่น 5 (AI ทำอะไร ระวังอะไร) | ผังต้นไม้ตัดสินใจแบบกฎ (โหนดแตกกิ่ง) มีโล่เครื่องหมายถูกกำกับ ข้างๆ มีหูฟังแพทย์ | 3:2 | 1536×1024 |
| 8 | `06-next.png` | แผ่น 6 (การใช้ต่อ) | อาคารโรงพยาบาลเล็ก กระบอกฐานข้อมูล และปลั๊กเชื่อมต่อที่มีแม่กุญแจ (อ่านอย่างเดียว) | 3:2 | 1536×1024 |
| 9 | `bg-shapes.png` | ทุกแผ่น (พื้นหลังตกแต่งมุมภาพ) | วงกลมและก้อนมนอ่อนๆ กระจายที่มุม เหลือกลางภาพว่าง | 3:2 (ครอปเป็น 16:9 ตอนใช้) | 1536×1024 |

แผ่น 4 (แผ่นเปิดคลิป) ไม่ใช้กราฟิก เป็นพื้นเรียบตามที่ออกแบบ

## 3) Prompt ทีละชิ้น

**วิธีใช้:** แนบภาพ style card จากข้อ 1 ในทุกข้อความ แล้ววาง prompt ของชิ้นนั้น prompt ทุกชิ้นมีบล็อก "กฎร่วม" ท้ายข้อความ (คัดลอกไปด้วย)

### 01-hero.png — แผ่น 1 — 1:1
```text
Use exactly the same visual style, palette and rendering as the attached
style card.
Subject: a single hero object, centered: a doctor's stethoscope whose
tubing forms a smooth winding path (a "track") that ends in a simple flat
heart shape. Teal #0F766E for the main shapes, navy #1B1E3C for the
chestpiece details, one small amber #F59E0B accent on the heart.
Aspect ratio 1:1 (1024x1024). PNG with a fully transparent background.
Object centered with at least 10% empty margin on all sides.

[กฎร่วม] No text, no letters, no numbers, no logos, no watermark. Do not
draw any app screen or user interface. No real human faces. No gradients,
no shadows, no background elements.
```

### 02-problem.png — แผ่น 2 — 1:1
```text
Use exactly the same visual style, palette and rendering as the attached
style card.
Subject: a single centered composition: an hourglass next to a stack of
blank lab-result paper sheets (plain rectangles with a few abstract grey-teal
bars, not letters) conveying "time spent looking through results". Teal for
the paper stack, navy for the hourglass frame, amber for the sand.
Aspect ratio 1:1 (1024x1024). PNG with a fully transparent background.
Object centered with at least 10% empty margin on all sides.

[กฎร่วม] No text, no letters, no numbers, no logos, no watermark. Do not
draw any app screen or user interface. No real human faces. No gradients,
no shadows, no background elements.
```

### 03-dt-1.png — แผ่น 3 ขั้น 1 "ฟัง" — 1:1
```text
Use exactly the same visual style, palette and rendering as the attached
style card.
Subject: a single centered icon-like illustration of "listening": two empty
overlapping speech bubbles (no text inside) and a simple ear shape beside
them. Teal bubbles, one navy bubble, a small amber accent dot.
Aspect ratio 1:1 (1024x1024). PNG with a fully transparent background.
Object centered with at least 10% empty margin on all sides.

[กฎร่วม] No text, no letters, no numbers, no logos, no watermark. Do not
draw any app screen or user interface. No real human faces. No gradients,
no shadows, no background elements.
```

### 03-dt-2.png — แผ่น 3 ขั้น 2 "ต้นแบบ" — 1:1
```text
Use exactly the same visual style, palette and rendering as the attached
style card.
Subject: a single centered icon-like illustration of "prototyping": a pencil
crossing a ruler, with one interlocking puzzle block beside them. Do not
draw a screen or wireframe of an app. Teal puzzle block, navy pencil and
ruler, amber pencil tip.
Aspect ratio 1:1 (1024x1024). PNG with a fully transparent background.
Object centered with at least 10% empty margin on all sides.

[กฎร่วม] No text, no letters, no numbers, no logos, no watermark. Do not
draw any app screen or user interface. No real human faces. No gradients,
no shadows, no background elements.
```

### 03-dt-3.png — แผ่น 3 ขั้น 3 "ทดสอบ" — 1:1
```text
Use exactly the same visual style, palette and rendering as the attached
style card.
Subject: a single centered icon-like illustration of "testing": a large
magnifying glass held over a clipboard checklist that shows three plain
check marks next to blank bars (no letters or numbers). Teal clipboard,
navy magnifier frame, amber check mark highlight.
Aspect ratio 1:1 (1024x1024). PNG with a fully transparent background.
Object centered with at least 10% empty margin on all sides.

[กฎร่วม] No text, no letters, no numbers, no logos, no watermark. Do not
draw any app screen or user interface. No real human faces. No gradients,
no shadows, no background elements.
```

### 03-dt-4.png — แผ่น 3 ขั้น 4 "ปรับ" — 1:1
```text
Use exactly the same visual style, palette and rendering as the attached
style card.
Subject: a single centered icon-like illustration of "refining": one large
gear and one small gear meshed together, a wrench crossing them, and a
circular arrow looping around the group. Teal large gear, navy small gear
and wrench, amber circular arrow.
Aspect ratio 1:1 (1024x1024). PNG with a fully transparent background.
Object centered with at least 10% empty margin on all sides.

[กฎร่วม] No text, no letters, no numbers, no logos, no watermark. Do not
draw any app screen or user interface. No real human faces. No gradients,
no shadows, no background elements.
```

### 05-ai.png — แผ่น 5 — 3:2
```text
Use exactly the same visual style, palette and rendering as the attached
style card.
Subject: one centered composition showing "rule-based checking, with a
human in charge": a simple decision tree (one root node branching into
three small nodes with plain connecting lines) next to a shield containing a
check mark, and a doctor's stethoscope resting beside the shield to suggest
the clinician decides. Teal tree and shield, navy stethoscope and node
outlines, amber on the check mark only. It must not look like a robot or a
brain.
Aspect ratio 3:2 landscape (1536x1024). PNG with a fully transparent
background. Composition centered with at least 10% empty margin on all sides.

[กฎร่วม] No text, no letters, no numbers, no logos, no watermark. Do not
draw any app screen or user interface. No real human faces. No gradients,
no shadows, no background elements.
```

### 06-next.png — แผ่น 6 — 3:2
```text
Use exactly the same visual style, palette and rendering as the attached
style card.
Subject: one centered composition showing "connecting read-only to the
hospital database for a pilot": a small hospital building (plain blocks,
a cross symbol made of two rectangles, no text) on the right, a database
cylinder on the left, and a connector cable with a plug between them that
carries a small padlock. Teal hospital and cylinder, navy cable and padlock,
amber on the padlock keyhole only.
Aspect ratio 3:2 landscape (1536x1024). PNG with a fully transparent
background. Composition centered with at least 10% empty margin on all sides.

[กฎร่วม] No text, no letters, no numbers, no logos, no watermark. Do not
draw any app screen or user interface. No real human faces. No gradients,
no shadows, no background elements.
```

### bg-shapes.png — ทุกแผ่น (พื้นหลังตกแต่ง) — 3:2
```text
Use exactly the same visual style, palette and rendering as the attached
style card.
Subject: a decorative background layer (not a single object): soft flat
rounded blobs, circles and arcs in light teal tints (#99F6E4 and #F0FDFA,
with a few in #0F766E at low visual weight and one tiny amber #F59E0B dot),
clustered along the four corners and edges. The central 60% of the image
must stay completely empty and transparent so slide content can sit on it.
Aspect ratio 3:2 landscape (1536x1024); it will be cropped to 16:9.
PNG with a fully transparent background.

[กฎร่วม] No text, no letters, no numbers, no logos, no watermark. Do not
draw any app screen or user interface. No real human faces. No gradients,
no shadows. No object or icon in the center.
```

## 4) ข้อควรรู้ตอนใช้งาน

- **พื้นโปร่งใส:** ChatGPT บางครั้งส่งภาพพื้นขาวแม้ขอโปร่งใส ถ้าเกิดขึ้น ให้ขอซ้ำว่า "same image on a solid pure white background" แล้วลบพื้นด้วยเครื่องมือลบพื้นหลัง ก่อนวางในสไลด์ให้เปิดดูบนพื้นสีเข้มว่าไม่มีขอบขาวค้าง
- **ความสม่ำเสมอ:** แนบ style card ในทุกข้อความ ถ้าชิ้นไหนเพี้ยน ให้ขอ "match the style card more closely" แทนการเปลี่ยน prompt ทั้งหมด
- **ตัวอักษรหลุด:** ถ้ามีตัวอักษรหรือตัวเลขโผล่ในภาพ ให้ขอซ้ำและเน้น "no text of any kind, replace with plain bars"
- **สไตล์อื่น:** ถ้าเปลี่ยนสไตล์ แก้เฉพาะบรรทัด "Style:" ในข้อ 1 แล้วสร้าง style card ใหม่ prompt รายชิ้นไม่ต้องแก้
- **ยังไม่ได้ทดสอบ:** prompt ทั้งหมดผมเขียนจากไฟล์โปรเจกต์ ยังไม่ได้ลองสร้างภาพจริงใน ChatGPT
