# public/models

Сюда кладутся оптимизированные GLB для продакшена (обычный git, не LFS —
файлы по несколько МБ после gltf-transform).

Для включения реальной модели самоката:

```bash
npm install -g @gltf-transform/cli
npm run optimize:model -- ../assets-src/scooter_source.glb scooter.glb
```

Вьюер ищет файл `models/scooter.glb`; если его нет, показывается
плейсхолдер из примитивов.
