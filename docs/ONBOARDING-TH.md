# ส่งต่องานให้เพื่อนในกลุ่ม (ใช้ Claude ของตัวเอง)

## A. เจ้าของโปรเจกต์ทำ (ครั้งเดียว)

### 1. GitHub: เพิ่มเพื่อนเป็น collaborator
1. ไปที่ https://github.com/Chanachol9923/1MobyCompetencyBBQ/settings/access
2. กด Add people แล้วใส่ username ของเพื่อน
3. ให้เพื่อนกดรับคำเชิญ

### 2. Supabase: เปลี่ยนรหัสฐานข้อมูลก่อนส่งให้เพื่อน (ถ้าต้องการ)
> ⚠ ถ้าเปลี่ยนรหัสแล้วไม่อัปเดต Vercel **เว็บจริงจะล่มทันที** ให้ทำครบทั้ง 4 ข้อติดกัน

1. **ตั้งรหัสใหม่:**
   - ไปที่ Supabase → Project Settings → Database → **Reset database password**
   - ใช้รหัสที่มีแค่ตัวอักษรและตัวเลข จะได้ไม่ต้อง URL-encode
2. **แก้ `.env` ในเครื่องตัวเอง** แก้ทั้ง `DATABASE_URL` (พอร์ต 6543) และ `DIRECT_URL` (พอร์ต 5432) เปลี่ยนแค่ส่วนรหัสผ่าน
3. **อัปเดต Vercel:**
   - ไปที่ Vercel → โปรเจกต์ `1moby-competency-bbq` → Settings → Environment Variables
   - แก้ `DATABASE_URL` และ `DIRECT_URL` ให้ตรงกับข้อ 2
4. **Deploy ใหม่:**
   - ไปที่ Vercel → Deployments → อันล่าสุด → ⋯ → **Redeploy**
   - รอจนขึ้น Ready แล้วลองเปิดเว็บ

### 3. ส่ง secret ให้เพื่อน **แบบส่วนตัว**
ส่งทางแชตส่วนตัว ห้ามส่งในกลุ่มใหญ่ ห้ามวางใน GitHub เพราะ repo เป็น public

| ตัวแปร | จำเป็นไหม | หมายเหตุ |
|---|---|---|
| `DATABASE_URL`, `DIRECT_URL` | จำเป็น | เป็นฐานข้อมูลจริง |
| `AUTH_SECRET` | จำเป็น | เพื่อนสร้างเองได้ด้วย `npx auth secret` (ใช้ค่าต่างจากของเว็บจริงได้) |
| `NEXT_PUBLIC_LOGIN_DOMAIN` | จำเป็น | ใส่ `1moby.com` |
| `NEXT_PUBLIC_ENABLE_DEMO_LOGIN` | แนะนำ | ใส่ `"true"` **ในเครื่องเท่านั้น** เพื่อใช้บัญชีทดสอบ |
| `SEED_DEMO_PASSWORD` | ใช้กับ DB ในเครื่อง | เพื่อนตั้งเองได้ (อย่างน้อย 10 ตัว มีตัวอักษรและตัวเลข) |
| `TYPHOON_API_KEY` | ใช้กับ AI/ซับไตเติล | **ให้เพื่อนสมัครคีย์ฟรีของตัวเอง**ที่ https://playground.opentyphoon.ai (คีย์เดิมเคยหลุดในแชต ควร rotate) |
| `BLOB_READ_WRITE_TOKEN` | ใช้ตอนอัปโหลดวิดีโอ/PDF | ส่งให้เฉพาะคนที่ต้องทำส่วนอัปโหลด |
| `CRON_SECRET` | ไม่จำเป็น | ใช้บน Vercel เท่านั้น |

### 4. (ไม่บังคับ) Vercel
Repo เป็น public จึงไม่ต้องเพิ่มเพื่อนใน Vercel เพราะ push เข้า `main` แล้ว deploy อัตโนมัติ
- ถ้า Vercel บล็อก deployment ของ commit ที่เพื่อนเป็นคนเขียน ให้เจ้าของกด Redeploy เอง
- อีกทางคือให้เพื่อนเปิด Pull Request แล้วเจ้าของเป็นคน merge

## B. เพื่อนทำ (ครั้งแรก)

1. ติดตั้ง Node.js 22 ขึ้นไป, Git และ Claude Code
2. Clone โปรเจกต์:
   ```
   git clone https://github.com/Chanachol9923/1MobyCompetencyBBQ.git
   cd 1MobyCompetencyBBQ
   npm install
   ```
3. ตั้งค่า secret:
   - คัดลอก `.env.example` เป็น `.env`
   - ใส่ค่าที่ได้จากเจ้าของ
   - ใส่ `TYPHOON_API_KEY` และ `BLOB_READ_WRITE_TOKEN` ลงใน `.env.local` (ถ้ามี)
4. รันเว็บด้วย `npm run dev` แล้วเปิด http://localhost:3000
   - บน Windows PowerShell ใช้ `npm.cmd run dev`
   - เว็บที่รันในเครื่องจะต่อฐานข้อมูลจริง กดดูได้ แต่**อย่ากดบันทึกข้อมูลทดสอบ**
5. ถ้าจะทดลองแก้ข้อมูล ให้ใช้ฐานข้อมูลในเครื่อง ดูหัวข้อ "Local database" ใน `CLAUDE.md`
6. เปิด Claude Code ในโฟลเดอร์โปรเจกต์ Claude จะอ่าน `CLAUDE.md` เองอัตโนมัติ

**ทางลัด:** ไม่ต้องทำข้อ 2–6 เอง แค่วางข้อความใน `docs/PASTE-TO-CLAUDE.md` ลงใน Claude Code แล้ว Claude จะ clone, ติดตั้ง, เตรียม `.env`, อ่านเอกสาร และตรวจเครื่องให้เอง

## C. กติกาทำงานร่วมกัน (กันชนกัน)

- **แบ่งงานกันคนละส่วน** และบอกในกลุ่มก่อนว่าใครแก้ไฟล์ไหน
- **ก่อนเริ่มงานทุกครั้งให้ `git pull`** ส่วนงานใหญ่ให้ทำใน branch แยกแล้วเปิด Pull Request
- **Migration ใหม่:**
  - ดูเลขล่าสุดใน `prisma/migrations/` ก่อน (ตอนนี้ล่าสุดคือ 0018) แล้วแจ้งในกลุ่มว่าจองเลขไหน
  - เลขห้ามซ้ำกัน
  - **ให้คนเดียวเป็นคนรัน migrate** กับฐานข้อมูลจริง
- **ห้าม commit:** `.env`, `.env.local`, รหัสผ่าน และคีย์ใดๆ
- **ก่อน push:** รัน `npx tsc --noEmit -p .` ให้ผ่าน เพราะ push เข้า `main` แล้วจะขึ้นเว็บจริงทันที
