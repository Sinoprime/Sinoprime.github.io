# ChinaBuy — MVP 设计文档 (v2)

> 目标：做一个 Superbuy 风格的代购站，**先做 MVP**：下单 → 报价 → 付款 → 采购 → 发货 → 物流。
> 形态：响应式网站（web）+ Telegram Mini App（同一套代码、同一个后端）。
> 语言：**全英文**界面。
> 后端：复用现有 Supabase 项目 `neatmclqqfdjonlwtpxv`，**新建 `shop_` 前缀表**，不动现有小程序表。
> 部署：Vercel / Netlify 免费子域名（如 `chinabuy.vercel.app`）。

---

## ✅ 已确认的最终决策

| 项目 | 决定 |
|---|---|
| 服务费 | **固定费 + 商品价百分比**（默认 $5 + 5%，管理员可调） |
| 币种 | **全部 USD** |
| 付款方式 | **两次付款**：首付（商品+国内运费+服务费+保险），国际运费发货前另付 |
| 注册 | 邮箱 + 密码，**开启邮箱验证**（接受默认限流） |
| 管理员 | 通过 `shop_admins` 表指定，不在前端写死 |

## v3 新增（导航 / 批量操作 / 批量下单）

| 功能 | 说明 |
|---|---|
| 导航重构 | 移除顶部 "New Order"；手机端汉堡菜单（Orders / Addresses / Settings / Admin / Sign out），点击空白收起；Admin 仅管理员可见 |
| 订单批量删除 | 勾选框 + Select All + Delete Selected；仅 NEW / CANCELLED 可勾选；二次确认 |
| 单条订单编辑 | 仅 NEW 状态可编辑（链接、数量、规格、备注、截图增删） |
| 批量下单（卡片） | 手机端折叠卡片，逐条添加，一次性提交多单 |
| Excel/CSV 批量导入 | ExcelJS 生成双 Sheet 模板（Order_Form + Instructions），上传后解析、校验、行内编辑、批量提交 |
| 客服气泡 | 后台可开关、自定义文字与任意链接 |

---

## 1. 角色

| 角色 | 权限 |
|---|---|
| **Customer**（注册用户） | 提交订单、查看报价、支付、查看物流、管理地址、取消订单（未报价前） |
| **Admin**（你） | 全部订单、报价、核验支付、更新状态、填运单号、管理用户 |

管理员通过 `shop_admins` 表配置（存 Supabase auth user id），不写死在前端。

---

## 2. 订单状态机

```
NEW ──(admin 报价)──► QUOTED ──(customer 接受报价)──► AWAITING_DEPOSIT
                                                            │ 客户付首付
                                                            ▼
                                                    DEPOSIT_PENDING
                                                            │ 管理员核验
                                                            ▼
                                                       PURCHASING
                                                            │ 管理员采购
                                                            ▼
                                                       PURCHASED
                                                            │ 管理员填国际运费
                                                            ▼
                                                    AWAITING_FINAL
                                                            │ 客户付尾款
                                                            ▼
                                                     FINAL_PENDING
                                                            │ 管理员核验
                                                            ▼
                                                      FINAL_PAID
                                                            │ 管理员发货+运单
                                                            ▼
                                                        SHIPPED
                                                            │ 客户确认收货
                                                            ▼
                                                       COMPLETED

任意非终态 ──(admin)──► CANCELLED
```

| 状态 | 英文显示 | 谁能操作 |
|---|---|---|
| NEW | Submitted | 客户提交 |
| QUOTED | Quoted | 管理员报价 |
| AWAITING_DEPOSIT | Awaiting deposit | 客户接受报价后 |
| DEPOSIT_PENDING | —（支付状态） | 客户提交付款 |
| PURCHASING | Purchasing | 管理员核验首付后 |
| PURCHASED | Purchased | 管理员 |
| AWAITING_FINAL | Awaiting shipping payment | 管理员填国际运费 |
| FINAL_PENDING | —（支付状态） | 客户提交尾款 |
| FINAL_PAID | Ready to ship | 管理员核验尾款 |
| SHIPPED | Shipped | 管理员发货 |
| COMPLETED | Completed | 客户确认收货 |
| CANCELLED | Cancelled | 管理员 / 客户（未报价前） |

**支付状态独立**：`UNPAID / DEPOSIT_PENDING / DEPOSIT_PAID / FINAL_PENDING / FINAL_PAID / REFUNDED`

---

## 3. 费用结构（全部 USD）

| 字段 | 含义 | 谁填 |
|---|---|---|
| `item_price` | 商品费 | 管理员报价 |
| `domestic_shipping` | 国内运费（到仓） | 管理员报价 |
| `service_fee` | 代购服务费 = **固定费 + 商品价 × 百分比** | 管理员报价（可改） |
| `insurance` | 保险（可选） | 管理员报价 |
| `intl_shipping` | 国际运费 | 管理员发货前填 |
| **deposit** | 首付 = 商品 + 国内运费 + 服务费 + 保险 | 系统计算 |
| **total** | 合计 = 首付 + 国际运费 | 系统计算 |

服务费默认：固定 **$5** + 商品价 **5%**，可在 Settings 调整。

---

## 4. 支付方式（两阶段）

**首付（Deposit）**：商品费 + 国内运费 + 服务费 + 保险
**尾款（Final）**：国际运费（发货前支付）

| 方式 | 实现 | 确认方式 |
|---|---|---|
| **PayPal** | `paypal.me` 链接 + 客户提交交易号 | 管理员核验 |
| **Card** | 走 PayPal 卡支付 | 同上 |
| **USDT (TRC20)** | 显示收款地址，客户提交 txid + 截图 | 管理员核验 |
| **Exchange UID** | 客户提交 UID + 金额 + 截图 | 管理员核验 |

MVP 阶段全部为**人工核验**（PayPal 自动回调放 P2，需要 Edge Function）。

---

## 5. 数据模型

### 5.1 `shop_profiles`
| 字段 | 类型 | 说明 |
|---|---|---|
| `id` | uuid PK | = auth.users.id |
| `email` | text | |
| `display_name` | text | |
| `telegram_id` | text | 绑定 TG 后写入 |
| `created_at` | timestamptz | |

### 5.2 `shop_orders`
| 字段 | 类型 | 说明 |
|---|---|---|
| `id` | bigserial PK | |
| `order_no` | text unique | 如 `CB-20261206-0001` |
| `user_id` | uuid → profiles | |
| `product_url` | text not null | 商品链接 |
| `product_title` | text | 客户可填 |
| `product_images` | jsonb | 客户上传截图 |
| `quantity` | int default 1 | |
| `variant` | text | 尺码/颜色 |
| `note` | text | 备注 |
| `status` | text | 状态机 |
| `payment_status` | text | 支付状态 |
| `item_price` | numeric(12,2) | |
| `domestic_shipping` | numeric(12,2) | |
| `service_fee` | numeric(12,2) | |
| `intl_shipping` | numeric(12,2) | |
| `insurance` | numeric(12,2) | |
| `tracking_number` | text | |
| `tracking_type` | text | domestic / international |
| `carrier` | text | 承运商（可选） |
| `address_id` | bigint → shop_addresses | |
| `created_at` / `updated_at` | timestamptz | |

### 5.3 `shop_order_messages`（Q&A 线程）
| 字段 | 说明 |
|---|---|
| `id` bigserial | |
| `order_id` → shop_orders | |
| `sender` text | customer / admin |
| `body` text | |
| `created_at` | |

### 5.4 `shop_payments`
| 字段 | 说明 |
|---|---|
| `id` bigserial | |
| `order_id` → shop_orders | |
| `method` text | paypal / usdt_trc20 / exchange_uid |
| `amount` numeric | |
| `currency` text | USD |
| `status` text | pending / verified / rejected |
| `reference` text | txid / UID |
| `proof_url` text | 截图 |
| `verified_by` uuid | |
| `verified_at` timestamptz | |
| `created_at` | |

### 5.5 `shop_addresses`
| 字段 | 说明 |
|---|---|
| `id` bigserial | |
| `user_id` → profiles | |
| `receiver` / `phone` / `country` / `province` / `city` / `address1` / `address2` / `zip` | |
| `is_default` bool | |

### 5.6 `shop_admins`
| 字段 | 说明 |
|---|---|
| `user_id` uuid PK → profiles | |

### 5.7 Storage
- `shop-products`（客户上传截图，public）
- `shop-payments`（支付凭证，public 或签名 URL）
- `shop-qc`（P2 QC 照片）

---

## 6. 页面结构（全英文）

### Public
| 路由 | 页面 |
|---|---|
| `/` | Home：三步说明 + 开始代购入口 |
| `/how-it-works` | 流程说明、费用说明、FAQ |
| `/login` | 登录/注册（邮箱 + 密码） |

### Customer
| 路由 | 页面 | 内容 |
|---|---|---|
| `/orders/new` | New Order | 贴链接、数量、规格、备注、上传截图、选地址 |
| `/orders` | My Orders | 列表（状态过滤） |
| `/orders/:id` | Order Detail | 报价明细、Q&A 线程、支付按钮、物流信息、时间线 |
| `/wallet` | Payments | 支付记录、待核验状态 |
| `/addresses` | Address Book | 增删改、设为默认 |
| `/profile` | Profile | 邮箱、TG 绑定、退出 |

### Admin
| 路由 | 页面 | 内容 |
|---|---|---|
| `/admin/orders` | Order Queue | 全部订单，按状态过滤，快速操作 |
| `/admin/orders/:id` | Order Editor | 报价（四项费用）、状态推进、运单、备注 |
| `/admin/payments` | Payment Verification | 待核验支付、通过/驳回、查看凭证 |
| `/admin/users` | Users | 用户列表、订单数、总额 |
| `/admin/settings` | Settings | 收款地址（USDT）、PayPal 配置说明、服务费默认值 |

### Telegram Mini App
打开同一站点，检测到 `Telegram.WebApp` 时：
- 自动尝试用 Telegram 身份登录（绑定 `telegram_id`）
- 隐藏注册/密码流程
- 布局适配手机（本来响应式就够了）

---

## 7. 权限（RLS）

| 表 | 客户 | 管理员 |
|---|---|---|
| profiles | 只读写自己 | 全部 |
| orders | 只读写自己的 | 全部 |
| order_messages | 自己订单内 | 全部 |
| payments | 自己订单内 | 全部 |
| addresses | 自己 | 全部 |
| admins | 只读自己是否是 admin | 全部 |

管理员判断：`exists(select 1 from shop_admins where user_id = auth.uid())`（SECURITY DEFINER 函数）。

**这次用真正的 Supabase Auth（JWT）**，不再用"信任客户端"模式，安全性比现在的 TG 小程序高一个等级。

---

## 8. 技术栈与部署

- **前端**：Vue 3 + Vite + Tailwind（和你现在用的技术一致）
- **后端**：Supabase（Auth + Postgres + Storage + Edge Functions）
- **Edge Functions**：`paypal-webhook`（校验支付）、`create-paypal-order`
- **部署**：Vercel（免费）→ `chinabuy-xxxx.vercel.app`，之后可绑自有域名
- **环境变量**：`VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY`

---

## 9. P1 交付清单

1. 数据库迁移 SQL（`shop_*` 表 + RLS + 管理员函数）
2. 前端工程（Vue 3 + Vite）
3. 页面：Home / Login / New Order / My Orders / Order Detail / Addresses
4. 管理端：Order Queue / Order Editor / Payment Verification
5. 支付：PayPal 占位（先手动确认）+ USDT/UID 人工核验
6. 部署到 Vercel 并验证

**P2（后续）**：QC 拍照、合单、运费自动计算、多语言、站内通知
