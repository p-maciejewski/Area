from rest_framework import serializers

from .models import ServiceSubscription


class SubscriptionSerializer(serializers.ModelSerializer):
    class Meta:
        model = ServiceSubscription
        # Never the tokens
        fields = ("service", "scope", "expires_at", "created_at", "updated_at")
        read_only_fields = fields
