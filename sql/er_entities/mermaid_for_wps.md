# 移民岛数据库 · 实体属性图（Mermaid）

**说明：** WPS 文字里一般**不能直接编辑/渲染** Mermaid。请把下面某个 ` ```mermaid ` 代码块**整段复制**到 [Mermaid Live Editor](https://mermaid.live)（或 VS Code / Obsidian 等支持 Mermaid 的编辑器）预览，再**导出 PNG/SVG** 插入 WPS。

样式：白底、黑框，中心为实体矩形，属性为圆角「体育场形」`([ ])`（接近椭圆），直线连接。

**表间连线：** 若需要「所有表用关系线连在一起」的总图，请优先使用下面 **§0** 的 `erDiagram`（Mermaid 会画出基数连线）。各表「实体—属性」放射图仍在 **§1–§11**；个案相关从表与 `han_immigrant_island` 的关联键均为 **`island_case`（逻辑外键，库中未必声明 DB FK）**；用户子模式中仅 **`analytics_password_reset_request.user_id → analytics_user.id`** 为显式多对一。

---

## 0 全局逻辑模型（表间关系总图 · 已连线）

基数约定（Mermaid `erDiagram`）：`||` 表示「恰好一侧参与」的一端，`o|` 为零或一条，`o{` 为零或多条。

```mermaid
%%{init: {'theme': 'base'}}%%
erDiagram
    analytics_user ||--o{ analytics_password_reset_request : "user_id"

    han_immigrant_island ||--o| location : "island_case 1:1 UK"
    han_immigrant_island ||--o{ time : "island_case 1:N"
    han_immigrant_island ||--o{ food : "island_case 1:N"
    han_immigrant_island ||--o{ building : "个案×维度 1:N"
    han_immigrant_island ||--o| art : "island_case 1:1"
    han_immigrant_island ||--o| ritual : "island_case 1:1"
    han_immigrant_island ||--o| religion : "island_case 1:1"
    han_immigrant_island ||--o{ resources : "island_case 1:N"

    analytics_user {
        int id PK
        varchar username UK
        varchar password
        varchar role
        varchar organization_unit
        varchar phone
        varchar approval_status
        datetime created_at
        datetime updated_at
    }

    analytics_password_reset_request {
        int id PK
        int user_id FK
        varchar status
        datetime created_at
        datetime resolved_at
    }

    han_immigrant_island {
        int id PK
        varchar island_case UK
        varchar immigration_type
        text geographic_location
        text historical_context
        text dietary_culture
        text architectural_style
        text language_feature
        text costume_culture
        text life_ritual
        text festival_custom
        text art_culture
        text religious_belief
        text livelihood_pattern
        datetime create_time
        datetime update_time
    }

    location {
        bigint id PK
        varchar island_case UK
        varchar migration_type
        mediumtext location_text
        varchar province
        varchar prefecture_city
        decimal center_lng
        decimal center_lat
        varchar parse_method
        mediumtext boundary_geojson
        int sort_order
        datetime create_time
        datetime update_time
    }

    time {
        bigint id PK
        varchar island_case
        varchar immigration_type
        int sort_order
        int start_year
        int end_year
        tinyint open_end
        varchar dynasty_label
        mediumtext geographic_location
        mediumtext stage_description
        decimal plot_lat
        decimal plot_lng
        mediumtext plot_boundaries_json
        datetime created_at
    }

    food {
        int id PK
        varchar island_case
        varchar keyword
        varchar category
        int hit_count
        varchar photo_path
        timestamp created_at
    }

    building {
        varchar island_case PK
        varchar type PK
        text value
        timestamp created_at
        timestamp updated_at
    }

    art {
        varchar island_case PK
        json ich_items_json
        json art_forms_json
        json migration_origin_tags_json
        text case_highlights
        timestamp created_at
        timestamp updated_at
    }

    ritual {
        varchar island_case PK
        varchar preservation_level
        text central_surrounding_diff
        json ceremony_stages_json
        timestamp created_at
        timestamp updated_at
    }

    religion {
        varchar island_case PK
        varchar preservation_level
        text central_surrounding_diff
        json ceremony_stages_json
        timestamp created_at
        timestamp updated_at
    }

    resources {
        int id PK
        varchar island_case
        varchar category
        varchar subcategory
        varchar title
        varchar url
        varchar resource_type
        timestamp created_at
    }
```

> 与仓库内 `sql/immigrant_analyze_er.mmd` 为同一逻辑模型；修改时请两处同步或只维护 `.mmd` 后复制到本节。

---

## 1 数据分析用户表

```mermaid
%%{init: {'theme': 'base'}}%%
flowchart TB
  E[数据分析用户表]
  id([主键 id])
  un([用户名])
  pw([密码])
  ro([角色])
  ou([组织单位])
  ph([电话])
  ap([审核状态])
  ct([创建时间])
  ut([更新时间])
  E --- id
  E --- un
  E --- pw
  E --- ro
  E --- ou
  E --- ph
  E --- ap
  E --- ct
  E --- ut
  classDef entity fill:#ffffff,stroke:#000000,stroke-width:2px,color:#000000
  classDef attr fill:#ffffff,stroke:#000000,stroke-width:1.2px,color:#000000
  class E entity
  class id,un,pw,ro,ou,ph,ap,ct,ut attr
```

---

## 2 密码重置申请表

```mermaid
%%{init: {'theme': 'base'}}%%
flowchart TB
  E[密码重置申请表]
  id([主键 id])
  ui([用户 id])
  st([处理状态])
  ca([申请时间])
  ra([处理完成时间])
  E --- id
  E --- ui
  E --- st
  E --- ca
  E --- ra
  classDef entity fill:#ffffff,stroke:#000000,stroke-width:2px,color:#000000
  classDef attr fill:#ffffff,stroke:#000000,stroke-width:1.2px,color:#000000
  class E entity
  class id,ui,st,ca,ra attr
```

---

## 3 移民岛个案宽表

```mermaid
%%{init: {'theme': 'base'}}%%
flowchart TB
  E[移民岛个案宽表]
  id([主键 id])
  ic([个案名称])
  it([移民类型])
  gl([地理位置])
  hc([历史脉络])
  dc([饮食])
  ar([建筑])
  lf([语言])
  cc([服饰])
  lr([人生仪礼])
  fc([节庆])
  ac([艺术])
  rb([宗教])
  lp([生计])
  c1([创建时间])
  u1([更新时间])
  E --- id
  E --- ic
  E --- it
  E --- gl
  E --- hc
  E --- dc
  E --- ar
  E --- lf
  E --- cc
  E --- lr
  E --- fc
  E --- ac
  E --- rb
  E --- lp
  E --- c1
  E --- u1
  classDef entity fill:#ffffff,stroke:#000000,stroke-width:2px,color:#000000
  classDef attr fill:#ffffff,stroke:#000000,stroke-width:1.2px,color:#000000
  class E entity
  class id,ic,it,gl,hc,dc,ar,lf,cc,lr,fc,ac,rb,lp,c1,u1 attr
```

---

## 4 地理位置解析表

```mermaid
%%{init: {'theme': 'base'}}%%
flowchart TB
  E[地理位置解析表]
  id([主键 id])
  ic([个案名称])
  mt([移民类型])
  lt([位置原文])
  pr([省级])
  pf([省州字段])
  ln([中心经度])
  la([中心纬度])
  pm([解析方式])
  gj([行政区边界 GeoJSON])
  so([排序])
  c1([创建时间])
  u1([更新时间])
  E --- id
  E --- ic
  E --- mt
  E --- lt
  E --- pr
  E --- pf
  E --- ln
  E --- la
  E --- pm
  E --- gj
  E --- so
  E --- c1
  E --- u1
  classDef entity fill:#ffffff,stroke:#000000,stroke-width:2px,color:#000000
  classDef attr fill:#ffffff,stroke:#000000,stroke-width:1.2px,color:#000000
  class E entity
  class id,ic,mt,lt,pr,pf,ln,la,pm,gj,so,c1,u1 attr
```

---

## 5 历史脉络时段表

```mermaid
%%{init: {'theme': 'base'}}%%
flowchart TB
  E[历史脉络时段表]
  id([主键 id])
  ic([个案名称])
  im([移民类型])
  so([时段排序])
  sy([起始年])
  ey([结束年])
  oe([是否延续至今])
  dl([朝代标签])
  gn([地理叙事])
  sd([阶段说明])
  plat([示意点纬度])
  plng([示意点经度])
  pj([路径边界 JSON])
  ca([创建时间])
  E --- id
  E --- ic
  E --- im
  E --- so
  E --- sy
  E --- ey
  E --- oe
  E --- dl
  E --- gn
  E --- sd
  E --- plat
  E --- plng
  E --- pj
  E --- ca
  classDef entity fill:#ffffff,stroke:#000000,stroke-width:2px,color:#000000
  classDef attr fill:#ffffff,stroke:#000000,stroke-width:1.2px,color:#000000
  class E entity
  class id,ic,im,so,sy,ey,oe,dl,gn,sd,plat,plng,pj,ca attr
```

---

## 6 饮食关键词表

```mermaid
%%{init: {'theme': 'base'}}%%
flowchart TB
  E[饮食关键词表]
  id([主键 id])
  ic([个案名称])
  kw([关键词])
  ca([饮食类型])
  hc([命中次数])
  pp([配图路径])
  cr([创建时间])
  E --- id
  E --- ic
  E --- kw
  E --- ca
  E --- hc
  E --- pp
  E --- cr
  classDef entity fill:#ffffff,stroke:#000000,stroke-width:2px,color:#000000
  classDef attr fill:#ffffff,stroke:#000000,stroke-width:1.2px,color:#000000
  class E entity
  class id,ic,kw,ca,hc,pp,cr attr
```

---

## 7 建筑维度表

```mermaid
%%{init: {'theme': 'base'}}%%
flowchart TB
  E[建筑维度表]
  pk1([主键 个案名称])
  pk2([主键 维度类型])
  vl([关键词取值])
  c1([创建时间])
  u1([更新时间])
  E --- pk1
  E --- pk2
  E --- vl
  E --- c1
  E --- u1
  classDef entity fill:#ffffff,stroke:#000000,stroke-width:2px,color:#000000
  classDef attr fill:#ffffff,stroke:#000000,stroke-width:1.2px,color:#000000
  class E entity
  class pk1,pk2,vl,c1,u1 attr
```

---

## 8 艺术文化归纳表

```mermaid
%%{init: {'theme': 'base'}}%%
flowchart TB
  E[艺术文化归纳表]
  ic([主键 个案名称])
  ij([非遗条目 JSON])
  af([艺术形式 JSON])
  tg([来源地标签 JSON])
  hl([个案特色提要])
  c1([创建时间])
  u1([更新时间])
  E --- ic
  E --- ij
  E --- af
  E --- tg
  E --- hl
  E --- c1
  E --- u1
  classDef entity fill:#ffffff,stroke:#000000,stroke-width:2px,color:#000000
  classDef attr fill:#ffffff,stroke:#000000,stroke-width:1.2px,color:#000000
  class E entity
  class ic,ij,af,tg,hl,c1,u1 attr
```

---

## 9 人生仪礼归纳表

```mermaid
%%{init: {'theme': 'base'}}%%
flowchart TB
  E[人生仪礼归纳表]
  ic([主键 个案名称])
  pl([礼制保留程度])
  df([与中原及周边差异])
  cj([仪式环节 JSON])
  c1([创建时间])
  u1([更新时间])
  E --- ic
  E --- pl
  E --- df
  E --- cj
  E --- c1
  E --- u1
  classDef entity fill:#ffffff,stroke:#000000,stroke-width:2px,color:#000000
  classDef attr fill:#ffffff,stroke:#000000,stroke-width:1.2px,color:#000000
  class E entity
  class ic,pl,df,cj,c1,u1 attr
```

---

## 10 宗教信仰归纳表

```mermaid
%%{init: {'theme': 'base'}}%%
flowchart TB
  E[宗教信仰归纳表]
  ic([主键 个案名称])
  pl([保留程度])
  df([与中原及周边差异])
  cj([祭祀与仪式 JSON])
  c1([创建时间])
  u1([更新时间])
  E --- ic
  E --- pl
  E --- df
  E --- cj
  E --- c1
  E --- u1
  classDef entity fill:#ffffff,stroke:#000000,stroke-width:2px,color:#000000
  classDef attr fill:#ffffff,stroke:#000000,stroke-width:1.2px,color:#000000
  class E entity
  class ic,pl,df,cj,c1,u1 attr
```

---

## 11 文献与链接资源表

```mermaid
%%{init: {'theme': 'base'}}%%
flowchart TB
  E[文献与链接资源表]
  id([主键 id])
  ic([个案名称])
  cg([资源大类])
  sb([子类别])
  ti([标题])
  ur([链接或路径])
  rt([资源类型])
  cr([创建时间])
  E --- id
  E --- ic
  E --- cg
  E --- sb
  E --- ti
  E --- ur
  E --- rt
  E --- cr
  classDef entity fill:#ffffff,stroke:#000000,stroke-width:2px,color:#000000
  classDef attr fill:#ffffff,stroke:#000000,stroke-width:1.2px,color:#000000
  class E entity
  class id,ic,cg,sb,ti,ur,rt,cr attr
```
