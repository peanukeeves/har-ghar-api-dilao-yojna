# Har Ghar सरकारी API Dilao Yojna

Last tested: **24 Dec 2026, 09:27 IST**

## Sansad

| API | Status | Response | Details |
|---|---|---|---|
| [Bills, both Houses](https://sansad.in/api_rs/legislation/getBills?loksabha=&sessionNo=&billName=&house=&ministryName=&billType=Government&billCategory=&billStatus=&introductionDateFrom=01%2F12%2F2025&introductionDateTo=31%2F12%2F2025&passedInLsDateFrom=&passedInLsDateTo=&passedInRsDateFrom=&passedInRsDateTo=&page=1&size=10&locale=en&sortOn=billIntroducedDate&sortBy=desc) | ✅ Working | 2.4 s | 10 records found |
| [Bill statuses](https://sansad.in/api_rs/legislation/getBillStatus?locale=en) | ✅ Working | 1.3 s | 9 records found |
| [Ministries](https://sansad.in/api_rs/legislation/getMinistryName?locale=en) | ✅ Working | 0.3 s | 68 records found |
| [Lok Sabha sessions](https://sansad.in/api_ls/business/getAllLoksabhaAndSession?locale=en) | ✅ Working | 0.5 s | 6 records found |
| [Member search](https://sansad.in/api_ls/member?loksabha=18&sitting=1&locale=en&searchText=tharoor&page=1&size=5) | ✅ Working | 0.3 s | 1 records found |
| [Lok Sabha questions](https://sansad.in/api_ls/question/qetFilteredQuestionsAns?loksabhaNo=18&sessionNumber=8&pageNo=1&locale=en&pageSize=3) | ✅ Working | 1.2 s | 3 records found |
| [Committees](https://sansad.in/api_ls/committee/allCommittee) | ✅ Working | 0.9 s | 81 records found |

## PRS India

| API | Status | Response | Details |
|---|---|---|---|
| [Bill search](https://prsindia.org/billtrack/category/billtrack?BillActsBillsParliamentSearch%5Btitle%5D=&BillActsBillsParliamentSearch%5Bbill_status_id%5D=&BillActsBillsParliamentSearch%5Bdate_of_introduction%5D=) | ✅ Working | 1.4 s | 985 records found |
| [Bill page with timeline](https://prsindia.org/billtrack/the-waqf-amendment-bill-2024) | ✅ Working | 0.3 s | 1 records found |
| [Acts of Parliament](https://prsindia.org/acts/parliament?title=&year=All) | ✅ Working | 0.4 s | 561 records found |
| [Committee reports](https://prsindia.org/policy/report-summaries?PolicyCommitteeReportsSearch%5Btitle%5D=&PolicyCommitteeReportsSearch%5Bparliament_commettee_id%5D=) | ✅ Working | 0.4 s | 476 records found |
| [State bills](https://prsindia.org/bills/states?title=&state=All&year=2024&page=1&per-page=50) | ✅ Working | 0.6 s | 49 records found |
