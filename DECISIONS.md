# قرارات التنفيذ — MEXICAN FOOD 39

## التقنيات والحدود
- الإبقاء على React 19 وTypeScript وVite وTailwind CSS وSupabase الحاليين؛ لا Firebase.
- Supabase هو الخلفية الوحيدة: PostgreSQL وAuth وRealtime وStorage وEdge Functions.
- الطلبات داخل المطعم فقط. لا توصيل، لا كاشير، لا دفع إلكتروني، ولا طلبات عن بُعد.
- لا تُحذف أو تُصفّر بيانات المطعم أو حساباته أو الطاولات. تغييرات قاعدة البيانات إضافية عبر migrations فقط.
- لا مفاتيح سرية في واجهة المتصفح أو المستودع. مفتاح Supabase publishable فقط في العميل.
- الحفاظ على شعار المطعم الرسمي دون إعادة رسمه أو استبداله.
- لا نضع صوراً مولّدة أو وهمية للمنتجات؛ الصورة الفارغة الأنيقة هي الحالة الافتراضية.

## بنية الطلب والأمان
- رمز QR للطاولة عشوائي عالي الإنتروبيا؛ يخزن الخادم hash فقط، ويرفض إنشاء الطلب من دون الرمز.
- الأسعار والتخصيصات تُراجع وتُحسب في PostgreSQL، ولا يثق الخادم بإجمالي يرسله المتصفح.
- منع التكرار بمفتاح idempotency فريد.
- لا يحصل الزبون على صلاحية SELECT عامة لجدول الطلبات. قراءة حالة طلبه تكون عبر RPC ضيقة تتحقق من رمز الطاولة ورقم الطلب وتعيد ملخصاً محدوداً.
- النادل هوية Supabase Auth مؤكدة مع app_metadata مُدارة من الخادم، وليس PIN من المتصفح.
- استلام الطلب ذري ومشروط بأن يكون غير مستلم؛ لا يمكن لنادلين استلام الطلب نفسه.
- عند الاستلام يسجل الخادم `presence_confirmed_at` كتأكيد من النادل على وجود الزبون فعلياً في الطاولة.
- QR الطلب يحمل مرجع الطلب فقط بصيغة `MF39-ORDER:<number>`؛ لا يمنح بحد ذاته صلاحية قراءة بيانات الطلب.
- حالات العمل: جديد، مستلم، قيد التحضير، مُقدَّم، ملغى. تبقى `waiter_notified` كمرحلة داخلية متوافقة مع النظام القائم.
- إلغاء الطلب متاح للنادل المعيّن فقط قبل التقديم.

## تجربة الاستخدام
- تصميم Mobile-first داكن ودافئ، بهوية مكسيكية، مع العربية RTL والفرنسية LTR.
- صفحة ترحيب خاصة برقم الطاولة ورسالة ترحيب قابلة للتعديل وروابط التواصل.
- قائمة عمودية شبيهة Reels مع شبكة منتجات وتصفية الأصناف.
- عدم عرض بيانات أو صور غير موجودة في قاعدة البيانات؛ المنتجات التي لا تملك صورة تستخدم placeholder بصرياً.
- دعم QR للطلب عبر كاميرا الهاتف مع إدخال رقم الطلب يدوياً كخيار وصول بديل.
- تنبيه صوتي بعد تفعيل المستخدم للصوت، مع اهتزاز على الأجهزة والمتصفحات الداعمة؛ لا نفترض أن المتصفح يسمح بالصوت التلقائي.

## بيئة العمل
- فرع التنفيذ: `feature/full-dine-in-experience`، مبني من `development`.
- Draft PR رقم 14 باتجاه `development`.
- عدم تعديل `main` أو دمج أي PR أو نشر إنتاجي أثناء التطوير.
- كل مرحلة تنتهي بفحوص البناء والأنواع والاختبارات المتاحة وتحديث `PROGRESS.md` وcommit.


## قرارات مرحلة التحصين (27-12-2026)
- الحفاظ على تدفق QR للزبون دون تسجيل دخول: لا نسحب صلاحية anon من RPC إرسال الطلب أو قراءة الحالة قبل تصميم بديل موثق ومختبر.
- إبقاء دوال النادل وإدارة QR محصورة بالأدوار المصرح بها، مع استمرار تحقق ملكية النادل داخل الدوال.
- تحسينات الفهارس تكون إضافية وغير مدمرة؛ لا حذف بيانات أو جداول أو سياسات لمجرد ظهور تحذير آلي.
- تحذيرات RLS المتعلقة بالأداء تُعالج فقط بعد مقارنة تعريفات السياسات الحالية واختبار عدم توسيع الوصول.
- لا دمج ولا نشر إنتاجي لتغييرات هذا الفرع قبل نجاح الفحوص ومراجعة PR.

- تضييق امتيازات الجداول: دور anon يملك SELECT فقط على الجداول العامة ذات سياسات القراءة العامة، ولا يملك أي امتياز على audit_logs أو جداول البيانات الخاصة.
- إزالة TRUNCATE وREFERENCES وTRIGGER من anon وauthenticated؛ لا تحتاجها واجهة المطعم، وهي امتيازات على مستوى الجدول لا يكفي RLS وحده لتقييدها.
- تبقى عمليات CRUD الخاصة بالإدارة تحت RLS؛ لا نسحب INSERT/UPDATE/DELETE من authenticated على جداول الإدارة لأن ذلك قد يعطل لوحة الإدارة، بل نختبرها تحت سياسات الدور.
- لا نسحب EXECUTE من anon على submit_dine_in_order وget_dine_in_order_status لأن الزبون يستخدم QR دون تسجيل دخول؛ يجب أن تبقى الدالتان محميتين بتحقق رمز الطاولة ومدخلات الطلب.


## هوية تطبيقات الإدارة والنادل
- تطبيق النادل له هوية مستقلة: شعار وأيقونة واسم وmanifest خاص به، دون تغيير شعار المطعم الرسمي أو شعار الإدارة.
- تطبيق الإدارة يحتفظ بهوية منفصلة وأيقونة خاصة به؛ لكل تطبيق manifest واسم اختصار مستقل.
- تعرض بطاقة الطلب صورة المنتج الحقيقية من جدول products عند توفرها؛ عند غياب الصورة تظهر حالة بديلة أنيقة ولا تُنشأ صورة وهمية.
- تفاصيل الطلب تعرض كل بند بوضوح مع الكمية والسعر وملاحظات الزبون، مع الإبقاء على مصدر البيانات والصلاحيات الحالية.


## Arabic-first product content and visitor language
- Product editors enter the product name, description, and ingredient summary in Arabic only.
- On product save, the authenticated owner/admin calls the protected Supabase Edge Function `translate-product`, which generates French and English text with Gemini and stores all three language variants in the existing JSONB fields. No schema migration is required.
- Translation is server-side; the Gemini API key must be stored as a Supabase Edge Function secret named `GEMINI_API_KEY`, never in a VITE_ variable or browser code.
- The public menu chooses a saved visitor language when available; otherwise it detects the browser's preferred language (Arabic, French, or English). The visitor can override it with the existing language switcher, and the choice is remembered locally.
- Arabic remains the fallback for unsupported browser languages. The existing language switcher and RTL/LTR behavior remain authoritative.
