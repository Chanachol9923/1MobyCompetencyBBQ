# ส่งต่องานให้เพื่อนในกลุ่ม (ใช้ Claude ของตัวเอง)

มี 2 แบบ เลือกแบบเดียว

| | แบบ 1: Supabase และ Vercel ของตัวเอง (**แนะนำ**) | แบบ 2: ใช้ฐานข้อมูลจริงร่วมกัน |
|---|---|---|
| ความปลอดภัย | กดบันทึก ทดสอบ หรือ migrate ได้เต็มที่ เว็บจริงไม่โดน | กดผิดครั้งเดียว ข้อมูลเว็บจริงพัง |
| รหัสฐานข้อมูลจริง | ไม่ต้องให้เพื่อน | ต้องส่งให้เพื่อน |
| ข้อมูล | เริ่มจากข้อมูลตัวอย่าง (seed) ไม่มีคอร์สหรือไฟล์ที่ admin สร้างบนเว็บจริง | เหมือนเว็บจริงทุกอย่าง |
| การส่งงานเข้าเว็บจริง | เปิด Pull Request แล้วเจ้าของ merge | push เข้า `main` ได้เลย |
| เวลาตั้งค่าครั้งแรก | ~20–30 นาที | ~10 นาที |

---

## แบบ 1: Supabase และ Vercel ของตัวเอง (แนะนำ)

### เจ้าของทำ
- ไม่ต้องทำอะไรเลย เพราะ repo เป็น public ใครก็ fork ได้
- ถ้าอยากให้เพื่อนสร้าง branch ใน repo หลักได้ ค่อยเพิ่มเพื่อนเป็น collaborator (ดูแบบ 2 ข้อ 1)

### เพื่อนทำ

**ทางลัด:** ไม่ต้องทำขั้นตอนข้างล่างเอง ให้วางข้อความใน `docs/PASTE-TO-CLAUDE.md` ลงใน Claude Code แล้วตอบว่าเลือก "แบบ 1" Claude จะพาทำทีละขั้นเอง

1. **Fork repo:**
   - เปิด https://github.com/Chanachol9923/1MobyCompetencyBBQ แล้วกด **Fork**
   - clone fork ของตัวเองลงเครื่อง แล้วรัน `npm install`
2. **สร้าง Supabase project:**
   - ไปที่ https://supabase.com → New project
   - เลือก region Singapore
   - ตั้งรหัสฐานข้อมูลเป็นตัวอักษรกับตัวเลขอย่างเดียว
3. **คัดลอก connection string:**
   - กด **Connect** แล้วเลือกแบบ **pooler** (`aws-0-...pooler.supabase.com`)
   - พอร์ต 6543 → `DATABASE_URL`
   - พอร์ต 5432 → `DIRECT_URL`
   - คัดลอก `.env.example` เป็น `.env` แล้วใส่ทั้งสองค่า
4. **ใส่ค่าอื่นใน `.env`:**
   - `AUTH_SECRET`: สร้างด้วย `npx auth secret`
   - `SEED_DEMO_PASSWORD`: ตั้งเอง อย่างน้อย 10 ตัว มีตัวอักษรและตัวเลข
   - `NEXT_PUBLIC_ENABLE_DEMO_LOGIN="true"`
   - `NEXT_PUBLIC_LOGIN_DOMAIN="1moby.com"`
5. **สร้างตารางและข้อมูลตัวอย่าง:**
   - รัน `npm run db:migrate` แล้วตามด้วย `npm run db:seed`
   - ทำได้เพราะเป็นฐานข้อมูลของตัวเอง
   - จะได้พนักงาน 22 คนและคอร์ส 39 คอร์ส
6. **Typhoon API key:** สมัครคีย์ฟรีที่ https://playground.opentyphoon.ai แล้วใส่ `TYPHOON_API_KEY` ใน `.env.local`
7. **รันในเครื่อง:**
   - รัน `npm run dev` แล้วเปิด http://localhost:3000
   - บน Windows PowerShell ใช้ `npm.cmd run dev`
8. **ขึ้น Vercel ของตัวเอง** (ถ้าอยากมีลิงก์ให้คนอื่นดู):
   1. ไปที่ https://vercel.com → Add New → Project → import fork ของตัวเอง
   2. ใส่ Environment Variables:
      - `DATABASE_URL`, `DIRECT_URL`, `AUTH_SECRET`
      - `CRON_SECRET` (สุ่มเอง)
      - `NEXT_PUBLIC_LOGIN_DOMAIN`, `NEXT_PUBLIC_ENABLE_DEMO_LOGIN`
      - `TYPHOON_API_KEY`
   3. สร้าง Blob store: Storage → Blob → Create แล้ว connect เข้าโปรเจกต์ จะได้ `BLOB_READ_WRITE_TOKEN` มาเอง
      - ถ้าจะใช้ token นี้ในเครื่องด้วย ให้รัน `npx vercel env pull .env.local`
   4. กด Deploy

### ส่งงานกลับเข้าเว็บจริง
1. **ดึงงานล่าสุดก่อนเริ่ม:**
   - `git remote add upstream https://github.com/Chanachol9923/1MobyCompetencyBBQ.git` (ทำครั้งเดียว)
   - จากนั้นทุกครั้งที่เริ่มงานให้รัน `git pull upstream main`
2. **ส่งงาน:** push เข้า fork ของตัวเอง แล้วเปิด **Pull Request** เข้า repo หลัก
3. **ถ้า PR มี migration ใหม่:**
   - เขียนในคำอธิบาย PR ให้ชัด
   - เจ้าของจะรัน migrate กับฐานข้อมูลจริงก่อน แล้วค่อย merge

---

## แบบ 2: ใช้ฐานข้อมูลจริงร่วมกัน

### เจ้าของทำ
1. **GitHub:** ไปที่ https://github.com/Chanachol9923/1MobyCompetencyBBQ/settings/access → Add people → ใส่ username ของเพื่อน แล้วให้เพื่อนกดรับคำเชิญ
2. **(ถ้าต้องการ) เปลี่ยนรหัสฐานข้อมูลก่อนส่ง**

   > ⚠ ถ้าเปลี่ยนรหัสแล้วไม่อัปเดต Vercel **เว็บจริงจะล่มทันที** ต้องทำครบทั้ง 4 ข้อติดกัน

   1. ไปที่ Supabase → Project Settings → Database → **Reset database password** ใช้รหัสที่มีแค่ตัวอักษรและตัวเลข
   2. แก้ `.env` ในเครื่องตัวเอง ทั้ง `DATABASE_URL` และ `DIRECT_URL` เปลี่ยนแค่ส่วนรหัสผ่าน
   3. ไปที่ Vercel → โปรเจกต์ `1moby-competency-bbq` → Settings → Environment Variables แล้วแก้ `DATABASE_URL` และ `DIRECT_URL` ให้ตรงกับข้อ 2
   4. ไปที่ Vercel → Deployments → อันล่าสุด → ⋯ → **Redeploy** รอจนขึ้น Ready แล้วลองเปิดเว็บ
3. **ส่ง secret ให้เพื่อนทางแชตส่วนตัว** ห้ามส่งในกลุ่มใหญ่ ห้ามใส่ใน GitHub เพราะ repo เป็น public

   | ตัวแปร | หมายเหตุ |
   |---|---|
   | `DATABASE_URL`, `DIRECT_URL` | ฐานข้อมูลจริง |
   | `BLOB_READ_WRITE_TOKEN` | ส่งเฉพาะคนที่ต้องทำส่วนอัปโหลด |
   | ตัวอื่น | เพื่อนตั้งเอง: `AUTH_SECRET` ใช้ `npx auth secret`, `TYPHOON_API_KEY` สมัครฟรีเอง, `NEXT_PUBLIC_ENABLE_DEMO_LOGIN="true"` ใช้ในเครื่องเท่านั้น |

### เพื่อนทำ
- วางข้อความใน `docs/PASTE-TO-CLAUDE.md` ลงใน Claude Code แล้วตอบว่าเลือก "แบบ 2"
- **ข้อห้าม:**
  - ห้าม `db:seed`
  - ห้าม migrate เอง (ให้เจ้าของเป็นคนรัน)
  - ห้ามกดบันทึกข้อมูลทดสอบ
- ถ้าต้องทดลองแก้ข้อมูล ให้ใช้ฐานข้อมูลในเครื่อง ดูหัวข้อ "Local database" ใน `CLAUDE.md`

---

## กติกาทำงานร่วมกัน (ใช้ทั้งสองแบบ)

- **แบ่งงานกันคนละส่วน** และบอกในกลุ่มก่อนว่าใครแก้ไฟล์ไหน
- **ดึงงานล่าสุดก่อนเริ่มทุกครั้ง** (`git pull`) งานใหญ่ให้ทำใน branch แยกแล้วเปิด Pull Request
- **Migration ใหม่:**
  - แจ้งในกลุ่มก่อนว่าจองเลขไหน ห้ามซ้ำกัน (ตอนนี้ล่าสุดคือ 0018)
  - **เจ้าของคนเดียวเป็นคนรัน migrate กับฐานข้อมูลจริง**
- **ห้าม commit:** `.env`, `.env.local`, รหัสผ่าน และคีย์ใดๆ
- **ก่อน push:** รัน `npx tsc --noEmit -p .` ให้ผ่าน เพราะ push เข้า `main` ของ repo หลักแล้วจะขึ้นเว็บจริงทันที
- **อยากรู้ว่าเคยคุยหรือตัดสินใจอะไรไปแล้ว:**
  - ดูสรุปใน `docs/PROJECT-CONTEXT.md`
  - บันทึกแชตเต็มขอได้จากเจ้าของ เป็นไฟล์ `chat-history.md` ที่ไม่อยู่ใน repo
