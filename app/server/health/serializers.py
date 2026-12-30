from rest_framework import serializers


class DependencySerializer(serializers.Serializer):
    status = serializers.CharField(help_text="ok, error, timeout, disabled or unknown")
    required = serializers.BooleanField()


class HealthSerializer(serializers.Serializer):
    status = serializers.CharField(help_text="ok, degraded or error")
    dependencies = serializers.DictField(child=DependencySerializer())
