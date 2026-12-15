from rest_framework.pagination import PageNumberPagination


class StandardPagination(PageNumberPagination):
    """?page=2&page_size=10. По умолчанию 50 записей, не больше 100 за раз."""

    page_size = 50
    page_size_query_param = "page_size"
    max_page_size = 100
