-- طلب المالك 2026-12-17: «المشاهدات للأسرة والمشاهدات للمنتج تظهر للجميع وبوضوح».
-- يُفعَّل الإعداد القائم `views.public` (كان مطفأً افتراضيًا منذ 5.25.0.0). يبقى مفتاحه في الإدارة
-- («المشاهدات والزوار») لمن أراد إطفاءه لاحقًا. لا تغيير على أي بيانات أخرى.
INSERT INTO jdatna.site_settings(key,value,updated_at)
VALUES ('views.public','on',now())
ON CONFLICT (key) DO UPDATE SET value='on', updated_at=now();
