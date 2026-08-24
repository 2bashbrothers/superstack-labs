[YT Instructions for permanent access key](https://www.youtube.com/watch?v=w33aFA0PSgM)

https://etucds-c2.myshopify.com/admin/oauth/authorize?client_id=f26860d31e308dd16e6c57f7b086f134&redirect_uri=http://localhost

1. create app with redirect url: http://localhost
2. add scopes
3. https://etucds-c2.myshopify.com/admin/oauth/authorize?client_id=f26860d31e308dd16e6c57f7b086f134&redirect_uri=http://localhost
4. get code from localhost url:
5. Send POSTMAN Request:
POST: https://etucds-c2.myshopify.com/admin/oauth/access_token?client_id=f26860d31e308dd16e6c57f7b086f134&client_se&code=xxx
Query String Params:
client_id
client_se
code

response:
```
{
    "access_token": "xxx",
    "scope": "read_all_orders,write_draft_orders,write_orders,write_products,customer_read_draft_orders,customer_write_orders"
}
```
