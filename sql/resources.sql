-- 统一资源表（大类：资讯报道、地方史料、研究专著、学术论文、影像图志；下为历史种子示例，category 字段可能仍为旧枚举）
CREATE TABLE resources (
    id INT AUTO_INCREMENT PRIMARY KEY COMMENT '主键ID',
    island_case VARCHAR(50) NOT NULL COMMENT '所属案例（如 tunbao、其他案例）',
    category VARCHAR(50) NOT NULL COMMENT '资源大类：资讯报道/地方史料/研究专著/学术论文/影像图志（存量库可能仍为旧大类）',
    subcategory VARCHAR(50) DEFAULT NULL COMMENT '子类别（如建筑文化、服饰文化等；各大类均可使用）',
    title VARCHAR(255) NOT NULL COMMENT '标题',
    url VARCHAR(500) NOT NULL COMMENT '链接地址',
    resource_type VARCHAR(20) NOT NULL DEFAULT 'link' COMMENT '资源类型：link=外部链接，file=附件存储',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间'
);

-- 插入所有数据（island_case = 'tunbao'），resource_type 均为 'link'
INSERT INTO resources (island_case, category, subcategory, title, url, resource_type) VALUES
-- 科研项目
('tunbao', '科研项目', NULL, '安顺学院屯堡文化研究中心简介——职能定位、研究方向与发展历程', 'http://gztpyj.asu.edu.cn/info/1173/2243.htm', 'link'),
('tunbao', '科研项目', NULL, '安顺学院屯堡文化研究中心机构设置——组织架构、部门职责与人员配置', 'http://gztpyj.asu.edu.cn/info/1173/2365.htm', 'link'),

-- 研究成果
('tunbao', '研究成果', NULL, '《屯堡文化研究》（2020年卷）出版发行', 'http://gztpyj.asu.edu.cn/info/1171/2186.htm', 'link'),
('tunbao', '研究成果', NULL, '《屯堡文化研究》（2019年卷）出版发行', 'http://gztpyj.asu.edu.cn/info/1171/2185.htm', 'link'),
('tunbao', '研究成果', NULL, '《明代贵州卫所研究》出版', 'https://mp.weixin.qq.com/s/nNz4m4tdsiDOhSAz3bVREw', 'link'),
('tunbao', '研究成果', NULL, '《屯堡文化与地域社会发展研究》出版', 'https://mp.weixin.qq.com/s/stDqfr_dBXKbrE9hKC6CTA', 'link'),
('tunbao', '研究成果', NULL, '《明代贵州屯堡社群研究》出版', 'https://mp.weixin.qq.com/s/McvDVGARz_UW1NfHyBPi_g', 'link'),

-- 文化文章（建筑文化）
('tunbao', '文化文章', '建筑文化', '屯堡建筑的军事防御功能探析', 'http://gztpyj.asu.edu.cn/info/1283/1399.htm', 'link'),
('tunbao', '文化文章', '建筑文化', '安顺屯堡石头建筑的文化内涵', 'http://gztpyj.asu.edu.cn/info/1283/1904.htm', 'link'),
('tunbao', '文化文章', '建筑文化', '屯堡建筑与地域文化的融合', 'http://gztpyj.asu.edu.cn/info/1283/2192.htm', 'link'),

-- 文化文章（服饰文化）
('tunbao', '文化文章', '服饰文化', '屯堡服饰的历史传承与文化象征', 'http://gztpyj.asu.edu.cn/info/1284/2183.htm', 'link'),
('tunbao', '文化文章', '服饰文化', '屯堡妇女服饰的审美特征', 'http://gztpyj.asu.edu.cn/info/1284/1400.htm', 'link'),
('tunbao', '文化文章', '服饰文化', '屯堡服饰与明代军屯文化的关联', 'http://gztpyj.asu.edu.cn/info/1284/1905.htm', 'link'),

-- 文化文章（方言文化）
('tunbao', '文化文章', '方言文化', '屯堡方言的语言特征与历史渊源', 'http://gztpyj.asu.edu.cn/info/1285/2229.htm', 'link'),
('tunbao', '文化文章', '方言文化', '屯堡方言与普通话的差异比较', 'http://gztpyj.asu.edu.cn/info/1285/2182.htm', 'link'),
('tunbao', '文化文章', '方言文化', '屯堡方言中的文化记忆', 'http://gztpyj.asu.edu.cn/info/1285/1940.htm', 'link'),

-- 文化文章（民俗文化）
('tunbao', '文化文章', '民俗文化', '屯堡地戏：活态的明代军傩遗存', 'https://mp.weixin.qq.com/s/YoXY2XTZKf5SMjC9YrJqJA', 'link'),
('tunbao', '文化文章', '民俗文化', '屯堡春节习俗的文化内涵', 'http://gztpyj.asu.edu.cn/info/1290/2087.htm', 'link'),
('tunbao', '文化文章', '民俗文化', '屯堡婚嫁习俗的历史演变', 'http://gztpyj.asu.edu.cn/info/1290/2084.htm', 'link'),
('tunbao', '文化文章', '民俗文化', '屯堡丧葬习俗与传统伦理观念', 'http://gztpyj.asu.edu.cn/info/1290/1681.htm', 'link'),
('tunbao', '文化文章', '民俗文化', '屯堡饮食习俗的文化特质', 'http://gztpyj.asu.edu.cn/info/1288/1403.htm', 'link'),
('tunbao', '文化文章', '民俗文化', '屯堡饮食与地域自然环境的适应', 'http://gztpyj.asu.edu.cn/info/1288/2000.htm', 'link'),
('tunbao', '文化文章', '民俗文化', '屯堡民俗：在传承中焕发新生机', 'https://mp.weixin.qq.com/s/I6X5dLjOVO6X1TdzqnsRDA', 'link'),

-- 图片资料
('tunbao', '图片资料', NULL, '屯堡文化景观图片集（一）', 'http://gztpyj.asu.edu.cn/info/1293/2245.htm', 'link'),
('tunbao', '图片资料', NULL, '屯堡民俗活动图片资料', 'http://gztpyj.asu.edu.cn/info/1293/2173.htm', 'link'),
('tunbao', '图片资料', NULL, '镜头下的屯堡：石头寨的岁月痕迹', 'https://mp.weixin.qq.com/s/wzjvpEQ7yDji5TdexHn96w', 'link'),
('tunbao', '图片资料', NULL, '屯堡服饰实拍：穿越六百年的衣冠传承', 'https://mp.weixin.qq.com/s/6elSMz_CX3fWJ-_Dm3r3Rw', 'link'),
('tunbao', '图片资料', NULL, '地戏表演精彩瞬间抓拍', 'https://mp.weixin.qq.com/s/0bpO85bBt7R5J3n8JCuw6A', 'link'),
('tunbao', '图片资料', NULL, '屯堡建筑细节图片展示', 'http://gztpyj.asu.edu.cn/info/1287/1946.htm', 'link'),

-- 报刊资料
('tunbao', '报刊资料', NULL, '屯堡文化相关报刊报道汇编', 'http://gztpyj.asu.edu.cn/info/1293/1412.htm', 'link'),
('tunbao', '报刊资料', NULL, '贵州日报：屯堡文化——明代军屯的活态遗存', 'https://share.eyesnews.cn/news/news-news_detail-news_id-11515116937446.html', 'link');

-- 插入隆里（longli）案例数据，resource_type 均为 'link'
INSERT INTO resources (island_case, category, subcategory, title, url, resource_type) VALUES
-- 1. 历史起源与军事移民政策（归入“研究成果”或“文化文章”，此处按内容归入“文化文章”）
('longli', '文化文章', '历史起源', '600多年隆里所村 步步为营的极致设计', 'https://www.gzrd.gov.cn/gzwh/202401/t20240108_83479326.html', 'link'),
('longli', '文化文章', '历史起源', '隆里古城：曾经戍守边关的重镇', 'http://szb.eyesnews.cn/pc/cont/202412/24/content_142306.html', 'link'),
('longli', '文化文章', '历史起源', '黔东军屯看隆里', 'https://gzszx.gov.cn/gzzxb/web/doc/detail/2020/A3', 'link'),
('longli', '文化文章', '历史起源', '朱元璋六子曾屯兵此处，古代军事移民地，如今的江南水乡', 'https://mp.weixin.qq.com/s/7d9BKJ5qNhaHXrBN4ffk3Q', 'link'),

-- 2. 建筑规划与防御空间形态（归入“建筑文化”）
('longli', '文化文章', '建筑文化', '600多年隆里所村 步步为营的极致设计', 'https://www.gzrd.gov.cn/gzwh/202401/t20240108_83479326.html', 'link'),
('longli', '文化文章', '建筑文化', '黔东军屯看隆里', 'https://gzszx.gov.cn/gzzxb/web/doc/detail/2020/A3', 'link'),
('longli', '文化文章', '建筑文化', '中国传统村落之隆里所', 'https://mp.weixin.qq.com/s/cWiBoJinNC2PszZDQDXf6A', 'link'),
('longli', '文化文章', '建筑文化', '隆里古城', 'https://mp.weixin.qq.com/s/EKq0ROfPaax-eokOJ-jnMA', 'link'),

-- 3. 文化孤岛现象与民俗传承（归入“民俗文化”）
('longli', '文化文章', '民俗文化', '这座长在稻田里的古城 被称为没有围墙的博物馆', 'http://gz.wenming.cn/jujiaogz/202508/t20250825_6917915.shtml', 'link'),
('longli', '文化文章', '民俗文化', '隆里 藏在深山里的明代军事古镇', 'https://lyzz.visitbeijing.com.cn/news/detail?id=24308', 'link'),
('longli', '文化文章', '民俗文化', '中国（贵州）历史文化名村行∣走进锦屏隆里古城', 'https://mp.weixin.qq.com/s/nrEKwWZqXPhSPI9KptNPTg', 'link'),
('longli', '文化文章', '民俗文化', '朱元璋六子曾屯兵此处，古代军事移民地，如今的江南水乡', 'https://mp.weixin.qq.com/s/7d9BKJ5qNhaHXrBN4ffk3Q', 'link'),

-- 4. 综合性研究与当代价值（归入“研究成果”）
('longli', '研究成果', NULL, '中国（贵州）历史文化名村行∣走进锦屏隆里古城', 'https://mp.weixin.qq.com/s/nrEKwWZqXPhSPI9KptNPTg', 'link'),
('longli', '研究成果', NULL, '大展屯图⑤∣ 寻踪隆里，青山绿水间的军屯遗梦', 'https://mp.weixin.qq.com/s/H6ktX8jSiEYCbAjmkAVLbw', 'link'),
('longli', '研究成果', NULL, '大展屯图⑤∣ 寻踪隆里，青山绿水间的军屯遗梦（二）', 'https://mp.weixin.qq.com/s/iVguZ2iaQQAmjRCi-kAoUg', 'link'),
('longli', '研究成果', NULL, '中国传统村落之隆里所', 'https://mp.weixin.qq.com/s/cWiBoJinNC2PszZDQDXf6A', 'link');