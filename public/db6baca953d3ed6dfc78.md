---
title: 【AWS】ムームードメインで取得したドメインをRoute53に登録する
tags:
  - AWS
  - ドメイン
  - route53
  - ムームードメイン
private: false
updated_at: '2025-03-26T10:28:29+09:00'
id: db6baca953d3ed6dfc78
organization_url_name: null
slide: false
ignorePublish: false
posting_campaign_uuid: null
agreed_posting_campaign_term: false
---
# 前提
+ ドメインはムームードメインで購入済み
+ AWSアカウントは作成済み

# やり方

## ホストゾーンを作成する＠Route53
![image.png](https://qiita-image-store.s3.ap-northeast-1.amazonaws.com/0/622183/c34ffe11-79eb-4b12-ac13-6fb6f731fcfa.png)

ドメイン名は購入したドメインを入力します。
説明は空白でも構いません。
インターネット上で公開するパブリックホストゾーンを、
限定されたネットワーク内で使用する場合はプライベートホストゾーンを選択します。

## NSレコードを確認する
![image.png](https://qiita-image-store.s3.ap-northeast-1.amazonaws.com/0/622183/5c4776ba-3c89-4812-b796-432fa9866574.png)
作成したホストゾーンのNSレコードを確認します。
**値/トラフィックのルーティング先**に4つレコードが表示されています。

## NSレコードをムームードメインに登録する＠ムームードメイン
ドメイン管理＞ネームサーバ設定変更から、購入したドメインを選択します。

![image.png](https://qiita-image-store.s3.ap-northeast-1.amazonaws.com/0/622183/8af3f6a1-6fff-4368-a7d8-3cb157a714c0.png)

**取得したドメインで使用する**のネームサーバ１〜４に前項で確認したNSレコードを1つずつ入力して保存します。

登録手順は以上です。

# ドメインのネームサーバ確認
```
nslookup -type=NS example.com
```
nslookupコマンドで登録したドメインのネームサーバを確認します。

<br>
<br>
<br>

```
% nslookup -type=NS example.com
Server:		192.168.11.1
Address:	192.168.11.1#53

Non-authoritative answer:
example.com	nameserver = ns-vvv.awsdns-aa.zzz.
example.com	nameserver = ns-xxx.awsdns-bb.zzz.
example.com	nameserver = ns-yyy.awsdns-cc.zzz.
example.com	nameserver = ns-zzz.awsdns-dd.xx.yy.

Authoritative answers can be found from:
```
登録したNSレコードが出力されれば登録完了が確認できています。

:::note warn
ムームードメインでのNSレコード登録からnslookupコマンドでの確認完了まで、
30分〜1時間くらいかかります。
:::
